import { initializeApp } from "firebase/app";
import {
  GoogleAuthProvider,
  getAuth,
  signInWithCredential,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  initializeFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import firebaseConfig from "../firebase-applet-config.json";
import type { DomainGrant, TabSlot, TabSummary } from "./protocol";

const app = initializeApp(firebaseConfig);
export const db = initializeFirestore(
  app,
  {
    ...(typeof window !== "undefined" ? { experimentalForceLongPolling: true } : {}),
    ignoreUndefinedProperties: true,
  },
  firebaseConfig.firestoreDatabaseId
);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return;
  }
  const probe = async () => {
    await getDocFromServer(doc(db, "test", "connection"));
  };
  try {
    await probe();
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      // Retry once after brief settle in case browser/WebView network just initialized
      await new Promise((resolve) => setTimeout(resolve, 1500));
      try {
        await probe();
      } catch (retryError) {
        if (
          retryError instanceof Error &&
          retryError.message.includes("the client is offline") &&
          (typeof navigator === "undefined" || navigator.onLine !== false)
        ) {
          console.error("Please check your Firebase configuration.");
        }
      }
    }
  }
}
void testConnection();

export async function signInWithGoogle(): Promise<User> {
  if (
    typeof window !== "undefined" &&
    window.yourwordAndroid?.isAndroidWebView &&
    window.yourwordAndroid.requestGoogleSignIn
  ) {
    const res = await window.yourwordAndroid.requestGoogleSignIn();
    if (res.cancelled) {
      throw new Error("Google sign-in was cancelled.");
    }
    if (res.error) {
      throw new Error(res.error);
    }
    if (res.idToken && res.idToken.trim().length > 20) {
      const credential = GoogleAuthProvider.credential(res.idToken);
      const userCred = await signInWithCredential(auth, credential);
      return userCred.user;
    }
    if (res.customTabLaunched) {
      throw new Error("Complete Google Sign-In in the Chrome Custom Tab and return to Your Word.");
    }
    throw new Error("Android Google Sign-In did not return a valid ID token.");
  }

  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function getIdTokenOrNull(forceRefresh = false): Promise<string | null> {
  if (!auth.currentUser) return null;
  return auth.currentUser.getIdToken(forceRefresh);
}

export async function ensureUserProfile(user: User): Promise<void> {
  if (!user.email) return;
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: user.email,
        displayName: (user.displayName ?? "").slice(0, 120),
        photoURL: (user.photoURL ?? "").slice(0, 512),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        ref,
        {
          email: user.email,
          displayName: (user.displayName ?? "").slice(0, 120),
          photoURL: (user.photoURL ?? "").slice(0, 512),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch (error) {
    // Do not crash app startup if rules are pending manual deployment
    console.warn("Could not sync user profile to Firestore:", path, error);
  }
}

export async function loadUserTabsFromFirestore(
  uid: string
): Promise<Array<Partial<TabSummary> & { slot: TabSlot }>> {
  const path = `users/${uid}/tabs`;
  try {
    const q = query(
      collection(db, "users", uid, "tabs"),
      where("ownerId", "==", uid),
      limit(8)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as {
        slot: TabSlot;
        url: string;
        title: string;
        homeUrl: string;
        aiAccessEnabled: boolean;
      })
      .filter((d) => d.slot >= 1 && d.slot <= 8);
  } catch (error) {
    console.warn("Skipping Firestore tab load:", path, error);
    return [];
  }
}

export async function saveTabToFirestore(
  uid: string,
  tab: TabSummary
): Promise<void> {
  const docId = `tab-${tab.slot}`;
  const ref = doc(db, "users", uid, "tabs", docId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        slot: tab.slot,
        url: tab.url.slice(0, 2048),
        title: tab.title.slice(0, 256),
        homeUrl: tab.homeUrl.slice(0, 2048),
        aiAccessEnabled: Boolean(tab.aiAccessEnabled),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        ref,
        {
          url: tab.url.slice(0, 2048),
          title: tab.title.slice(0, 256),
          homeUrl: tab.homeUrl.slice(0, 2048),
          aiAccessEnabled: Boolean(tab.aiAccessEnabled),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch (error) {
    console.warn("Skipping Firestore tab save:", `users/${uid}/tabs/${docId}`, error);
  }
}

export async function loadPersistentGrantsFromFirestore(
  uid: string
): Promise<DomainGrant[]> {
  try {
    const q = query(
      collection(db, "users", uid, "grants"),
      where("ownerId", "==", uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as {
        domain: string;
        level: DomainGrant["level"];
        scope: DomainGrant["scope"];
      };
      return {
        domain: data.domain,
        level: data.level,
        scope: data.scope,
        updatedAt: new Date().toISOString(),
      };
    });
  } catch {
    return [];
  }
}

export async function saveDomainGrantToFirestore(
  uid: string,
  grant: DomainGrant
): Promise<void> {
  const docId = grant.domain.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 128);
  const ref = doc(db, "users", uid, "grants", docId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        domain: grant.domain.slice(0, 253),
        level: grant.level,
        scope: grant.scope,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        ref,
        {
          level: grant.level,
          scope: grant.scope,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch {
    // ignore if rules not yet deployed
  }
}

export async function deleteDomainGrantFromFirestore(
  uid: string,
  domain: string
): Promise<void> {
  const docId = domain.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 128);
  try {
    await deleteDoc(doc(db, "users", uid, "grants", docId));
  } catch {
    // ignore
  }
}
