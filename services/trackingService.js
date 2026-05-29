// @ts-nocheck
const Tracking = require("../models/Tracking");
const Employee = require("../models/Employee");

const logLocation = async (data, file) => {
    const {
        agentId,
        latitude,
        longitude,
        accuracy,
        clientName,
        notes,
        visitStatus,
        address,
    } = data;

    if (!agentId || !latitude || !longitude) {
        const error = new Error("agentId, latitude and longitude are required");
        error.statusCode = 400;
        throw error;
    }

    const agent = await Employee.findById(agentId);
    if (!agent) {
        const error = new Error("Agent (employee) not found");
        error.statusCode = 404;
        throw error;
    }
    if (!agent.isFieldAgent) {
        const error = new Error(`${agent.firstName} ${agent.lastName} is not marked as a Field Agent`);
        error.statusCode = 400;
        throw error;
    }

    await Tracking.updateMany(
        { agent: agentId, isLatest: true },
        { $set: { isLatest: false } }
    );

    let visitImage = data.visitImage || "";
    if (file) {
        visitImage = `/uploads/images/${file.filename}`;
    }

    const ping = await Tracking.create({
        agent: agentId,
        latitude: parseFloat(latitude),
        longitude: parseFloat(longitude),
        accuracy: accuracy || 0,
        clientName: clientName || "",
        notes: notes || "",
        visitStatus: visitStatus || "Travelling",
        address: address || "",
        visitImage,
        date: new Date(),
        isLatest: true,
    });

    await ping.populate("agent", "firstName lastName employeeId department designation");
    return ping;
};

const getLiveAgents = async () => {
    const fieldAgents = await Employee.find({
        isFieldAgent: true,
        status: "Active",
    }).select("_id firstName lastName employeeId department designation");

    if (fieldAgents.length === 0) {
        return [];
    }

    const agentIds = fieldAgents.map((a) => a._id);
    const latestPings = await Tracking.find({
        agent: { $in: agentIds },
        isLatest: true,
    }).populate("agent", "firstName lastName employeeId department designation");

    const agentMap = {};
    latestPings.forEach((ping) => {
        agentMap[ping.agent._id.toString()] = ping;
    });

    return fieldAgents.map((agent) => {
        const ping = agentMap[agent._id.toString()];
        return {
            agent: {
                _id: agent._id,
                firstName: agent.firstName,
                lastName: agent.lastName,
                employeeId: agent.employeeId,
                department: agent.department,
                designation: agent.designation,
            },
            hasLocation: !!ping,
            latitude: ping?.latitude || null,
            longitude: ping?.longitude || null,
            accuracy: ping?.accuracy || null,
            clientName: ping?.clientName || "",
            notes: ping?.notes || "",
            visitStatus: ping?.visitStatus || "Unknown",
            address: ping?.address || "",
            visitImage: ping?.visitImage || "",
            lastSeen: ping?.createdAt || null,
        };
    });
};

const getAgentHistory = async (agentId, date) => {
    const targetDate = date ? new Date(date) : new Date();
    const start = new Date(targetDate.setHours(0, 0, 0, 0));
    const end = new Date(targetDate.setHours(23, 59, 59, 999));

    const agent = await Employee.findById(agentId).select("firstName lastName employeeId isFieldAgent");
    if (!agent) {
        const error = new Error("Agent not found");
        error.statusCode = 404;
        throw error;
    }

    const history = await Tracking.find({
        agent: agentId,
        date: { $gte: start, $lte: end },
    }).sort({ createdAt: 1 });

    const summary = {
        totalPings: history.length,
        clientsVisited: [...new Set(history.filter((h) => h.clientName).map((h) => h.clientName))],
        timeOnField: history.length > 1
            ? Math.round((new Date(history[history.length - 1].createdAt) - new Date(history[0].createdAt)) / 60000)
            : 0,
        firstPing: history[0]?.createdAt || null,
        lastPing: history[history.length - 1]?.createdAt || null,
    };

    return {
        agent: {
            name: `${agent.firstName} ${agent.lastName}`,
            employeeId: agent.employeeId,
        },
        summary,
        history,
    };
};

const getTrackingStats = async () => {
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const end = new Date(); end.setHours(23, 59, 59, 999);

    const [
        totalFieldAgents,
        activeToday,
        totalPingsToday,
        atClientNow,
    ] = await Promise.all([
        Employee.countDocuments({ isFieldAgent: true, status: "Active" }),
        Tracking.distinct("agent", { date: { $gte: start, $lte: end } }),
        Tracking.countDocuments({ date: { $gte: start, $lte: end } }),
        Tracking.countDocuments({ isLatest: true, visitStatus: "At Client" }),
    ]);

    return {
        totalFieldAgents,
        activeToday: activeToday.length,
        inactiveToday: totalFieldAgents - activeToday.length,
        totalPingsToday,
        atClientNow,
    };
};

const toggleFieldAgent = async (employeeId) => {
    const employee = await Employee.findById(employeeId);
    if (!employee) {
        const error = new Error("Employee not found");
        error.statusCode = 404;
        throw error;
    }

    if (!employee.isFieldAgent && employee.department !== "Marketing" && employee.department !== "Sales") {
        const error = new Error("Only employees from Marketing or Sales departments can be field agents");
        error.statusCode = 400;
        throw error;
    }

    employee.isFieldAgent = !employee.isFieldAgent;
    await employee.save({ validateBeforeSave: false });
    return employee;
};

const deleteTracking = async (id) => {
    const record = await Tracking.findByIdAndDelete(id);
    if (!record) {
        const error = new Error("Record not found");
        error.statusCode = 404;
        throw error;
    }
    return record;
};

module.exports = {
    logLocation,
    getLiveAgents,
    getAgentHistory,
    getTrackingStats,
    toggleFieldAgent,
    deleteTracking,
};
