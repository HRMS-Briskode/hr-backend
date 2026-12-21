// @ts-nocheck

const https = require("https");
const User = require("../models/User");

const EXPO_PUSH_HOST = "exp.host";
const EXPO_PUSH_PATH = "/--/api/v2/push/send";
const EXPO_CHUNK_SIZE = 100;
const EXPO_TOKEN_REGEX = /^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/;

const isValidExpoPushToken = (token) => {
  return typeof token === "string" && EXPO_TOKEN_REGEX.test(token.trim());
};

const normalizePlatform = (platform) => {
  const value = String(platform || "android").trim().toLowerCase();
  if (["android", "ios", "web"].includes(value)) return value;
  return "android";
};

const postToExpoPushApi = (messages) => {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(messages);
    const headers = {
      Accept: "application/json",
      "Accept-Encoding": "gzip, deflate",
      "Content-Type": "application/json",
      "Content-Length": Buffer.byteLength(payload),
    };

    if (process.env.EXPO_ACCESS_TOKEN) {
      headers.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;
    }

    const req = https.request(
      {
        hostname: EXPO_PUSH_HOST,
        path: EXPO_PUSH_PATH,
        method: "POST",
        headers,
        timeout: 10000,
      },
      (res) => {
        let rawBody = "";
        res.on("data", (chunk) => {
          rawBody += chunk;
        });
        res.on("end", () => {
          try {
            const parsed = rawBody ? JSON.parse(rawBody) : {};
            if (res.statusCode >= 200 && res.statusCode < 300) {
              resolve(parsed);
            } else {
              const errMsg = parsed?.errors?.[0]?.message || `Expo Push API HTTP ${res.statusCode}`;
              reject(new Error(errMsg));
            }
          } catch (parseErr) {
            reject(new Error(`Invalid JSON response from Expo Push API: ${parseErr.message}`));
          }
        });
      }
    );

    req.on("timeout", () => {
      req.destroy(new Error("Expo Push API request timed out"));
    });

    req.on("error", (err) => {
      reject(err);
    });

    req.write(payload);
    req.end();
  });
};

const removeInvalidTokens = async (tokens) => {
  if (!Array.isArray(tokens) || tokens.length === 0) return;
  try {
    await User.updateMany(
      { "pushTokens.token": { $in: tokens } },
      { $pull: { pushTokens: { token: { $in: tokens } } } }
    );
  } catch (err) {
    console.error("[PushNotification] Failed to prune unregistered tokens:", err.message);
  }
};

const sendExpoPushMessages = async (messages) => {
  if (!Array.isArray(messages) || messages.length === 0) return [];

  const results = [];

  for (let i = 0; i < messages.length; i += EXPO_CHUNK_SIZE) {
    const chunk = messages.slice(i, i + EXPO_CHUNK_SIZE);
    try {
      const response = await postToExpoPushApi(chunk);
      const tickets = Array.isArray(response?.data) ? response.data : [];
      const unregisteredTokens = [];

      tickets.forEach((ticket, idx) => {
        if (ticket?.status === "error") {
          const failedToken = chunk[idx]?.to;
          const errorCode = ticket?.details?.error;
          console.warn(
            `[PushNotification] Delivery ticket error (${errorCode || "unknown"}):`,
            ticket?.message || "Unknown Expo push error"
          );
          if (errorCode === "DeviceNotRegistered" && failedToken) {
            unregisteredTokens.push(failedToken);
          }
        }
      });

      if (unregisteredTokens.length > 0) {
        await removeInvalidTokens(unregisteredTokens);
      }

      results.push(...tickets);
    } catch (err) {
      console.error("[PushNotification] Expo Push API chunk failed:", err.message);
    }
  }

  return results;
};

const registerUserDeviceToken = async (userId, { token, platform = "android" }) => {
  const cleanToken = typeof token === "string" ? token.trim() : "";
  if (!isValidExpoPushToken(cleanToken)) {
    const err = new Error("Invalid Expo push token format");
    err.statusCode = 400;
    throw err;
  }

  const user = await User.findById(userId).select("+pushTokens");
  if (!user) {
    const err = new Error("User not found");
    err.statusCode = 404;
    throw err;
  }
  if (!user.isActive) {
    const err = new Error("User account is inactive");
    err.statusCode = 403;
    throw err;
  }

  const normalizedPlatform = normalizePlatform(platform);

  // Ensure this physical device token is detached from any previous user on the same device
  await User.updateMany(
    { _id: { $ne: user._id }, "pushTokens.token": cleanToken },
    { $pull: { pushTokens: { token: cleanToken } } }
  );

  const existingIndex = (user.pushTokens || []).findIndex((t) => t.token === cleanToken);
  if (existingIndex >= 0) {
    user.pushTokens[existingIndex].platform = normalizedPlatform;
    user.pushTokens[existingIndex].createdAt = new Date();
  } else {
    user.pushTokens.push({
      token: cleanToken,
      platform: normalizedPlatform,
      createdAt: new Date(),
    });
  }

  await user.save({ validateBeforeSave: false });
  return { token: cleanToken, platform: normalizedPlatform };
};

const unregisterUserDeviceToken = async (userId, token) => {
  const cleanToken = typeof token === "string" ? token.trim() : "";
  if (!cleanToken) {
    const err = new Error("Push token is required");
    err.statusCode = 400;
    throw err;
  }

  await User.updateOne(
    { _id: userId },
    { $pull: { pushTokens: { token: cleanToken } } }
  );

  return { removed: true };
};

const resolveRecipientUsers = async ({ recipientUser, recipientRole, excludeUserId }) => {
  const queries = [];

  if (recipientUser) {
    queries.push(
      User.findOne({ _id: recipientUser, isActive: true }).select("_id pushTokens").lean()
    );
  }

  if (recipientRole) {
    const roleFilter =
      recipientRole === "admin"
        ? { role: { $in: ["admin", "hr"] }, isActive: true }
        : { role: recipientRole, isActive: true };

    queries.push(User.find(roleFilter).select("_id pushTokens").lean());
  }

  if (queries.length === 0) return [];

  const resolved = await Promise.all(queries);
  const flatUsers = resolved.flat().filter(Boolean);

  const excludeStr = excludeUserId ? String(excludeUserId) : null;
  const uniqueById = new Map();

  for (const u of flatUsers) {
    const idStr = String(u._id);
    if (excludeStr && idStr === excludeStr) continue;
    if (!uniqueById.has(idStr)) {
      uniqueById.set(idStr, u);
    }
  }

  return Array.from(uniqueById.values());
};

const sendPushNotificationToUsers = async ({
  recipientUser,
  recipientRole,
  excludeUserId,
  title,
  message,
  type = "info",
  link = "",
  notificationId,
}) => {
  try {
    if (!title && !message) return;

    const users = await resolveRecipientUsers({
      recipientUser,
      recipientRole,
      excludeUserId,
    });

    if (!users || users.length === 0) return;

    const tokenSet = new Set();
    for (const user of users) {
      const entries = Array.isArray(user.pushTokens) ? user.pushTokens : [];
      for (const entry of entries) {
        if (entry?.token && isValidExpoPushToken(entry.token)) {
          tokenSet.add(entry.token.trim());
        }
      }
    }

    if (tokenSet.size === 0) return;

    const messages = Array.from(tokenSet).map((token) => ({
      to: token,
      sound: "default",
      title: String(title || "HRMS Notification"),
      body: String(message || ""),
      channelId: "default",
      priority: "high",
      data: {
        type: String(type || "info"),
        link: String(link || ""),
        ...(notificationId ? { notificationId: String(notificationId) } : {}),
      },
    }));

    await sendExpoPushMessages(messages);
  } catch (err) {
    console.error("[PushNotification] sendPushNotificationToUsers error:", err.message);
  }
};

module.exports = {
  isValidExpoPushToken,
  registerUserDeviceToken,
  unregisterUserDeviceToken,
  sendExpoPushMessages,
  sendPushNotificationToUsers,
};
