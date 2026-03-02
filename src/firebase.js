import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getDatabase } from 'firebase/database';

const firebaseConfig = {
    apiKey: "AIzaSyDnBiffplN9VFWwmC37uudnEnwayWCkvlU",
    authDomain: "studysync-342.firebaseapp.com",
    databaseURL: "https://studysync-342-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "studysync-342",
    storageBucket: "studysync-342.firebasestorage.app",
    messagingSenderId: "857763869309",
    appId: "1:857763869309:web:30440ce81562c1776f7714",
    measurementId: "G-H0VKXG6FE4"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getDatabase(app);
