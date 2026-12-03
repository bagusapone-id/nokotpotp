const firebaseConfig = {
  apiKey: "AIzaSyC_Hty6PUNW-K9sYdssiRN1pw_pmT_WrDc",
  authDomain: "ratu-nokos.firebaseapp.com",
  databaseURL: "https://ratu-nokos-default-rtdb.firebaseio.com",
  projectId: "ratu-nokos",
  storageBucket: "ratu-nokos.firebasestorage.app",
  messagingSenderId: "37014122929",
  appId: "1:37014122929:web:1719a5b076f81520ee8d90",
};

firebase.initializeApp(firebaseConfig);

const firebaseAuth = firebase.auth();
const firebaseDB   = firebase.database();
