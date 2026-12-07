
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { initializeApp } = require("firebase-admin/app");
const {
  getFirestore,
  Timestamp
} = require("firebase-admin/firestore");

initializeApp();

const db = getFirestore();

exports.deleteExpiredMessages = onSchedule(
  "every 5 minutes",
  async () => {
    const now = Timestamp.now();

    const snapshot = await db.collection("inbox")
      .where("expiresAt", "<=", now)
      .get();

    if (snapshot.empty) {
      console.log("No expired messages.");
      return;
    }

    const batch = db.batch();

    snapshot.docs.forEach((item) => {
      batch.delete(item.ref);
    });

    await batch.commit();

    console.log(
      `Deleted ${snapshot.size} expired messages.`
    );
  }
);
