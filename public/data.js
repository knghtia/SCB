// --- Firebase config (same across both pages) ---
const firebaseConfig = {
  apiKey: "AIzaSyBjmTNOKz_kQccDF1Dq4_KAMBgvgL5cWIU",
  authDomain: "rndtest-ec9b6.firebaseapp.com",
  projectId: "rndtest-ec9b6",
  storageBucket: "rndtest-ec9b6.firebasestorage.app",
  messagingSenderId: "859742396808",
  appId: "1:859742396808:web:f98e04a9e9ca2fe66bda3d"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

// 🚫 Turn OFF auth persistence so old sessions don’t sneak in (dev-friendly)
auth.setPersistence(firebase.auth.Auth.Persistence.NONE).catch(console.error);

// --- Login ---
document.getElementById("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;

  try {
    await auth.signInWithEmailAndPassword(email, password);
    alert("Logged in!");
  } catch (err) {
    alert("Login failed: " + err.message);
  }
});

// --- Logout ---
document.getElementById("logoutBtn").addEventListener("click", () => {
  auth.signOut().catch(console.error);
});

// --- Auth state: show/hide form and bind submit once ---
auth.onAuthStateChanged((user) => {
  const infoSection = document.getElementById("infoSection");
  if (user) {
    infoSection.style.display = "block";
    bindSubmitOnce(user);
  } else {
    infoSection.style.display = "none";
  }
});

function bindSubmitOnce(user) {
  const form = document.getElementById("userForm");
  if (form.dataset.bound === "true") return;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    // --- Collect fields ---
    // User
    const name = document.getElementById("name").value;
    const phone = document.getElementById("phone").value;
    const address = document.getElementById("address").value;
    const scbSerialNumber = document.getElementById("scbSerialNumber").value;
    const baseQrCode = document.getElementById("baseQrCode").value;
    const role = document.getElementById("role").value;
    const pinFallback = document.getElementById("pinFallback").value;
    const publicKey = document.getElementById("publicKey").value;

    // Parcel
    const courierId = document.getElementById("courierId").value;
    const status = document.getElementById("status").value;
    const qrKeyId = document.getElementById("qrKeyId").value;
    const deliveryAddress = document.getElementById("deliveryAddress").value;
    const deliveredAtRaw = document.getElementById("deliveredAt").value;
    const retrievedAtRaw = document.getElementById("retrievedAt").value;

    const deliveredAt = deliveredAtRaw ? new Date(deliveredAtRaw) : null;
    const retrievedAt = retrievedAtRaw ? new Date(retrievedAtRaw) : null;

    try {
      // Save user doc (id = uid)
      await db.collection("users").doc(user.uid).set({
        uid: user.uid,
        name,
        phone,
        address,
        email: user.email,
        scbSerialNumber,
        baseQrCode,
        role,
        pinFallback,
        publicKey,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });

      // Save parcel (auto id)
      await db.collection("parcels").add({
        recipientId: user.uid,
        courierId,
        status,
        qrKeyId,
        deliveryAddress,
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        deliveredAt,
        retrievedAt
      });

      alert("Info saved successfully.");
    } catch (err) {
      console.error("Error saving to Firestore:", err);
      alert("Failed to save data: " + err.message);
    }
  });

  form.dataset.bound = "true";
}
