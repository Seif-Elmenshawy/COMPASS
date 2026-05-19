import { initializeApp } from "firebase/app";
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
  updateProfile,
} from "firebase/auth";

import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  onSnapshot,
  serverTimestamp,
} from "firebase/firestore";

const cfg = {
  apiKey: "AIzaSyB7DOosG7q_rOWKrHWQ9YRGbVjbEdeBNWk",
  authDomain: "compass-physics.firebaseapp.com",
  projectId: "compass-physics",
  storageBucket: "compass-physics.firebasestorage.app",
  messagingSenderId: "23031754615",
  appId: "1:23031754615:web:d9a5e5f68035f6c2f47b72",
  measurementId: "G-0K8Z4SGR4Q",
};

const app = initializeApp(cfg);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();

// exports
export {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
  updateProfile,
  doc,
  getDoc,
  setDoc,
  onSnapshot,
  serverTimestamp,
};