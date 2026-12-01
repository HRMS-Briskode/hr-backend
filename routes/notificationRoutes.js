const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const {
  getNotifications,
  markRead,
  markAllRead,
  registerDevice,
  unregisterDevice,
} = require("../controllers/notificationController");

const router = express.Router();

router.get("/", protect, getNotifications);
router.patch("/read-all", protect, markAllRead);
router.patch("/:id/read", protect, markRead);
router.post("/register-device", protect, registerDevice);
router.delete("/unregister-device", protect, unregisterDevice);

module.exports = router;
