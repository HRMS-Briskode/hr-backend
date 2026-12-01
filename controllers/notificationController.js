// @ts-nocheck

const notificationService = require("../services/notificationService");
const pushNotificationService = require("../services/pushNotificationService");
const { sendSuccess, sendError, sendNotFound, sendBadRequest } = require("../utils/responseHandler");

const getNotifications = async (req, res) => {
  try {
    const { limit = 10, unread } = req.query || {};
    const unreadOnly = String(unread) === "1" || String(unread).toLowerCase() === "true";
    const notifications = await notificationService.getNotificationsForUser(req.user, { limit, unreadOnly });
    return sendSuccess(res, notifications);
  } catch (error) {
    return sendError(res, "Failed to fetch notifications", 500, error.message);
  }
};

const markRead = async (req, res) => {
  try {
    const record = await notificationService.markNotificationRead(req.params.id, req.user);
    if (!record) return sendNotFound(res, "Notification");
    return sendSuccess(res, record, "Notification marked as read");
  } catch (error) {
    return sendError(res, "Failed to update notification", 500, error.message);
  }
};

const markAllRead = async (req, res) => {
  try {
    await notificationService.markAllRead(req.user);
    return sendSuccess(res, {}, "Notifications marked as read");
  } catch (error) {
    return sendError(res, "Failed to update notifications", 500, error.message);
  }
};

const registerDevice = async (req, res) => {
  try {
    const { token, platform } = req.body || {};
    if (!token) {
      return sendBadRequest(res, "Expo push token is required");
    }

    const result = await pushNotificationService.registerUserDeviceToken(req.user._id, {
      token,
      platform,
    });

    return sendSuccess(res, { registered: true, platform: result.platform }, "Device registered for push notifications");
  } catch (error) {
    if (error.statusCode === 400) {
      return sendBadRequest(res, error.message);
    }
    return sendError(res, error.message || "Failed to register device", error.statusCode || 500, error.message);
  }
};

const unregisterDevice = async (req, res) => {
  try {
    const token = req.body?.token || req.query?.token;
    if (!token) {
      return sendBadRequest(res, "Expo push token is required");
    }

    await pushNotificationService.unregisterUserDeviceToken(req.user._id, token);
    return sendSuccess(res, { unregistered: true }, "Device unregistered from push notifications");
  } catch (error) {
    if (error.statusCode === 400) {
      return sendBadRequest(res, error.message);
    }
    return sendError(res, error.message || "Failed to unregister device", error.statusCode || 500, error.message);
  }
};

module.exports = {
  getNotifications,
  markRead,
  markAllRead,
  registerDevice,
  unregisterDevice,
};
