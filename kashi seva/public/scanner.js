const firebaseConfig = {
  apiKey: "AIzaSyCCCNLDhSSXzomzOGbiCNpCnkjvLjAWxz0",
authDomain: "kashi-seva.firebaseapp.com",
projectId: "kashi-seva",
};
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const firestore = firebase.firestore();

const loginSection = document.getElementById('login-section');
const scannerSection = document.getElementById('scanner-section');
const loginStatus = document.getElementById('login-status');
const qrStatus = document.getElementById('qr-status');

async function scannerLogin() {
  const email = document.getElementById('email').value;
  const pass = document.getElementById('password').value;
  try {
    const cred = await auth.signInWithEmailAndPassword(email, pass);
    const tokenResult = await cred.user.getIdTokenResult(true);
    if (tokenResult.claims.scanner || tokenResult.claims.admin) {
      loginSection.style.display = 'none';
      scannerSection.style.display = 'block';
      startQrScanner();
    } else {
      loginStatus.textContent = "Access denied: not a scanner account.";
      await auth.signOut();
    }
  } catch (err) {
    loginStatus.textContent = "Login failed: " + err.message;
  }
}

function logout() {
  auth.signOut();
  loginSection.style.display = 'block';
  scannerSection.style.display = 'none';
  qrStatus.textContent = '';
}

function startQrScanner() {
  const html5QrCode = new Html5Qrcode("qr-scanner");
  Html5Qrcode.getCameras().then(cameras => {
    if (cameras && cameras.length) {
      const cameraId = cameras[0].id;
      html5QrCode.start(
        cameraId,
        { fps: 10, qrbox: 250 },
        async (decodedText) => {
          qrStatus.textContent = "Scanned: " + decodedText;
          html5QrCode.pause();

          let codeId = decodedText;
          try {
            const url = new URL(decodedText);
            if (url.searchParams.has('c')) codeId = url.searchParams.get('c');
          } catch(e) {}

          try {
            const qrRef = firestore.collection('qrCodes').doc(codeId);
            await firestore.runTransaction(async (tx) => {
              const snap = await tx.get(qrRef);
              if (!snap.exists) throw new Error("Invalid QR");
              const data = snap.data();
              const now = firebase.firestore.Timestamp.now();
              if (data.used) throw new Error("Already used");
              if (data.expiresAt && data.expiresAt.toMillis() < now.toMillis()) throw new Error("Expired");
              tx.update(qrRef, { used: true, usedAt: now });
            });
            qrStatus.textContent = "✅ Entry allowed";
          } catch (err) {
            qrStatus.textContent = "❌ " + err.message;
          } finally {
            setTimeout(() => html5QrCode.resume(), 2000);
          }
        });
    }
  }).catch(err => qrStatus.textContent = "Camera error: " + err);
}
