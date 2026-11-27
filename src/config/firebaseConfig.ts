import appletConfig from '../../firebase-applet-config.json';

/**
 * ملف إعدادات Firebase المركزي
 * ---------------------------------------------------------
 * يقرأ التطبيق الإعدادات تلقائياً من الملف الجذري:
 * /firebase-applet-config.json
 *
 * لتبديل المشروع بمشروع Firebase آخر خاص بك:
 * 1. افتح لوحة تحكم Firebase -> إعدادات المشروع (Project Settings).
 * 2. انسخ قيم firebaseConfig (apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId).
 * 3. ضعها في ملف /firebase-applet-config.json في المجلد الرئيسي للمشروع.
 *    (إذا كنت تستخدم قاعدة البيانات الافتراضية، اجعل firestoreDatabaseId مساوياً لـ "(default)").
 */
export const FIREBASE_CONFIG = {
  apiKey: appletConfig.apiKey,
  authDomain: appletConfig.authDomain,
  projectId: appletConfig.projectId,
  storageBucket: appletConfig.storageBucket,
  messagingSenderId: appletConfig.messagingSenderId,
  appId: appletConfig.appId,
  firestoreDatabaseId: appletConfig.firestoreDatabaseId,
};

/**
 * البريد الإلكتروني المخصص لصلاحية المسؤول (Admin Panel)
 * يجب مطابقة هذا البريد مع قاعدة بيانات Firestore Rules في /firestore.rules
 */
export const ADMIN_EMAIL = 'abbasmsan3339@gmail.com';
