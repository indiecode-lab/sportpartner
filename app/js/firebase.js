// All Firebase access of the site. Same documents as the iOS app;
// firestore.rules are the security boundary.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  initializeAppCheck, ReCaptchaEnterpriseProvider,
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app-check.js";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  sendPasswordResetEmail, signInWithPopup, GoogleAuthProvider, EmailAuthProvider,
  reauthenticateWithCredential, reauthenticateWithPopup, deleteUser, signOut as authSignOut,
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  getFirestore, collection, collectionGroup, doc, query, where, orderBy, limit,
  getDocFromServer, getDocsFromServer, setDoc, updateDoc, deleteDoc, writeBatch,
  deleteField, serverTimestamp, onSnapshot, documentId, Timestamp,
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { firebaseConfig, recaptchaSiteKey } from "./config.js";
import { language } from "./i18n.js";
import { RETENTION, accepting, isExpired, isUpcoming, removing } from "./match-model.js";

// Local preview: the token is printed to the browser console and must be
// added in Firebase Console → App Check → Manage debug tokens.
if (location.hostname === "localhost") self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;

const app = initializeApp(firebaseConfig);
initializeAppCheck(app, {
  provider: new ReCaptchaEnterpriseProvider(recaptchaSiteKey),
  isTokenAutoRefreshEnabled: true,
});
const auth = getAuth(app);
const db = getFirestore(app);

const PAGE = 50;
const ref = (...path) => doc(db, ...path);

// Without a connection Firestore writes would wait forever.
function requireConnection() {
  if (!navigator.onLine) throw Object.assign(new Error("offline"), { code: "unavailable" });
}

function requireUser(uid) {
  if (auth.currentUser?.uid !== uid) {
    throw Object.assign(new Error("account changed"), { code: "app/account-changed" });
  }
}

// MARK: Account

export const onUser = (callback) => onAuthStateChanged(auth, callback);
export const signUp = (email, password) => createUserWithEmailAndPassword(auth, email, password);
export const signIn = (email, password) => signInWithEmailAndPassword(auth, email, password);

// The device is removed first: afterwards the rules do not allow it.
export async function signOut() {
  await Promise.race([removeDevice(), new Promise((resolve) => setTimeout(resolve, 3000))]);
  await authSignOut(auth);
}

export function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider());
}

export function resetPassword(email) {
  auth.languageCode = language();
  return sendPasswordResetEmail(auth, email);
}

export const usesPassword = () =>
  auth.currentUser.providerData.some((provider) => provider.providerId === "password");

function googleProvider() {
  auth.languageCode = language();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return provider;
}

// MARK: Profiles

export async function loadProfile(uid) {
  return (await getDocFromServer(ref("users", uid))).data() ?? null;
}

export async function loadPlayers() {
  const snapshot = await getDocsFromServer(query(collection(db, "discoverProfiles"), limit(500)));
  return snapshot.docs.map((document) => document.data());
}

export async function loadPlayer(uid) {
  return (await getDocFromServer(ref("discoverProfiles", uid))).data() ?? null;
}

// Published profiles by id; hidden ones are just not returned.
export async function loadProfiles(uids) {
  const chunks = [];
  for (let start = 0; start < uids.length; start += 30) chunks.push(uids.slice(start, start + 30));
  const pages = await Promise.all(chunks.map((ids) => getDocsFromServer(query(
    collection(db, "discoverProfiles"), where(documentId(), "in", ids), limit(ids.length),
  ))));
  return pages.flatMap((page) => page.docs.map((document) => document.data()));
}

// The private profile, its public copies and cancelled matches change
// together. player: null removes the published profile.
// coach: shared fields of a published coach page, or null.
export async function saveProfile(uid, { profile, player, coach, cancelledMatchIDs }) {
  requireConnection();
  requireUser(uid);
  const batch = writeBatch(db);
  batch.set(ref("users", uid), profile);
  if (player) batch.set(ref("discoverProfiles", uid), player);
  else batch.delete(ref("discoverProfiles", uid));
  if (coach) {
    batch.update(ref("coachProfiles", uid), { ...coach, facebook: coach.facebook ?? deleteField() });
  }
  for (const id of cancelledMatchIDs) batch.update(ref("matches", id), { status: "cancelled" });
  await batch.commit();
}

// Matches created in the app that hiding the profile cancels.
export async function upcomingMatchIDs(uid) {
  const snapshot = await getDocsFromServer(query(
    collection(db, "matches"), where("creatorUID", "==", uid),
    orderBy("startAt", "desc"), limit(PAGE),
  ));
  return snapshot.docs.map(readMatch).filter(isUpcoming).map((match) => match.id);
}

// MARK: Safety

export async function loadBlocked(uid) {
  return (await getDocFromServer(ref("userBlocks", uid))).data()?.users ?? {};
}

const reportRef = (uid, player) => ref("reports", `${uid}_${player.id}`);
const reportData = (uid, player, reason) => ({
  reporterUID: uid,
  reportedUID: player.id,
  reportedName: player.name.slice(0, 80),
  reason,
  createdAt: serverTimestamp(),
});

export async function report(uid, player, reason) {
  requireConnection();
  const existing = await getDocFromServer(reportRef(uid, player));
  if (existing.exists()) {
    throw Object.assign(new Error("already reported"), { code: "app/already-reported" });
  }
  requireUser(uid);
  await setDoc(reportRef(uid, player), reportData(uid, player, reason));
}

// Like in the app, a block also creates a report and removes the
// friendship. A request they declined stays, so it cannot be sent again.
export async function block(uid, player) {
  requireConnection();
  const [existing, friendships] = await Promise.all([
    getDocFromServer(reportRef(uid, player)),
    getDocsFromServer(query(
      collection(db, "friendships"), where("uids", "array-contains", uid), limit(300),
    )),
  ]);
  requireUser(uid);

  const batch = writeBatch(db);
  batch.set(ref("userBlocks", uid), { users: { [player.id]: player.name } }, { merge: true });
  if (!existing.exists()) batch.set(reportRef(uid, player), reportData(uid, player, "blocked"));
  const friendship = friendships.docs.find((document) => document.data().uids.includes(player.id));
  if (friendship && friendship.data().status !== "declined") batch.delete(friendship.ref);
  await batch.commit();
}

export async function unblock(uid, playerUID) {
  requireConnection();
  requireUser(uid);
  await updateDoc(ref("userBlocks", uid), { [`users.${playerUID}`]: deleteField() });
}

// MARK: Friends (friendships/{uidA_uidB})

const friendshipRef = (uid, other) => ref("friendships", [uid, other].sort().join("_"));

export function watchFriendships(uid, onChange, onError) {
  return onSnapshot(
    query(collection(db, "friendships"), where("uids", "array-contains", uid), limit(300)),
    (snapshot) => onChange(snapshot.docs.map((document) => document.data())), onError,
  );
}

// The rules compare the names with the published profiles.
export async function sendFriendRequest(uid, playerUID) {
  requireConnection();
  const [me, player] = await Promise.all([loadPlayer(uid), loadPlayer(playerUID)]);
  if (!me) throw Object.assign(new Error("hidden"), { code: "app/profile-hidden" });
  if (!player) throw Object.assign(new Error("gone"), { code: "app/player-gone" });
  requireUser(uid);
  await setDoc(friendshipRef(uid, playerUID), {
    uids: [uid, playerUID].sort(),
    requesterUID: uid,
    names: { [uid]: me.name, [playerUID]: player.name },
    status: "pending",
    createdAt: serverTimestamp(),
  });
}

export async function answerFriendRequest(uid, playerUID, status) {
  requireConnection();
  requireUser(uid);
  await updateDoc(friendshipRef(uid, playerUID), { status });
}

export async function removeFriendship(uid, playerUID) {
  requireConnection();
  requireUser(uid);
  await deleteDoc(friendshipRef(uid, playerUID));
}

// MARK: Matches

function readMatch(document) {
  const data = document.data();
  return { ...data, id: document.id, startAt: data.startAt.toMillis() };
}
const requestsOf = (matchID) => collection(db, "matches", matchID, "requests");
const expiry = (match) => Timestamp.fromMillis(match.startAt + RETENTION);
const notAvailable = () => Object.assign(new Error("not available"), { code: "app/match-changed" });

export async function loadOpenMatches(sport) {
  const snapshot = await getDocsFromServer(query(
    collection(db, "matches"), where("sport", "==", sport), where("status", "==", "open"),
    where("startAt", ">", Timestamp.now()), orderBy("startAt"), limit(100),
  ));
  return snapshot.docs.map(readMatch);
}

// null when the match was deleted.
export const watchMatch = (id, onChange, onError) => onSnapshot(ref("matches", id),
  (document) => onChange(document.exists() ? readMatch(document) : null), onError);

export const watchMyRequest = (id, uid, onChange, onError) => onSnapshot(
  ref("matches", id, "requests", uid), (document) => onChange(document.data() ?? null), onError,
);

// For the creator, oldest first.
export const watchRequests = (id, onChange, onError) => onSnapshot(
  query(requestsOf(id), orderBy("createdAt"), limit(PAGE)),
  (snapshot) => onChange(snapshot.docs.map((document) => document.data())), onError,
);

export async function loadMyMatches(uid) {
  const [createdPage, requestPage] = await Promise.all([
    getDocsFromServer(query(collection(db, "matches"), where("creatorUID", "==", uid),
      orderBy("startAt", "desc"), limit(PAGE))),
    getDocsFromServer(query(collectionGroup(db, "requests"), where("applicantUID", "==", uid),
      orderBy("createdAt", "desc"), limit(PAGE))),
  ]);

  // My matches a day after the start are deleted with their requests;
  // a failure is retried next time.
  const all = createdPage.docs.map(readMatch);
  await Promise.all(all.filter(isExpired).map((match) => deleteMatch(ref("matches", match.id)).catch(console.error)));
  const created = all.filter((match) => !isExpired(match));

  const pending = {};
  await Promise.all(created.filter(isUpcoming).map(async (match) => {
    const page = await getDocsFromServer(query(requestsOf(match.id), where("status", "==", "pending"), limit(PAGE)));
    pending[match.id] = page.size;
  }));

  const ids = requestPage.docs.map((document) => document.ref.parent.parent.id);
  const matches = new Map();
  for (let start = 0; start < ids.length; start += 30) {
    const chunk = ids.slice(start, start + 30);
    const page = await getDocsFromServer(query(
      collection(db, "matches"), where(documentId(), "in", chunk), limit(chunk.length),
    ));
    page.docs.forEach((document) => matches.set(document.id, readMatch(document)));
  }

  const requested = [];
  for (const [index, document] of requestPage.docs.entries()) {
    const request = document.data();
    const match = matches.get(ids[index]);
    if (match) requested.push({ match, request });
    // A request can outlive its match when it was sent while the match
    // was being deleted. The rules keep a declined one.
    else if (request.status !== "declined") deleteDoc(document.ref).catch(console.error);
  }
  return { created, pending, requested: requested.filter(({ request }) => request.status !== "withdrawn") };
}

export async function createMatch(match) {
  requireConnection();
  requireUser(match.creatorUID);
  const reference = doc(collection(db, "matches"));
  await setDoc(reference, {
    ...match,
    id: reference.id,
    startAt: Timestamp.fromMillis(match.startAt),
    createdAt: serverTimestamp(),
    expireAt: expiry(match),
  });
  return reference.id;
}

export async function cancelMatch(match) {
  requireConnection();
  await updateDoc(ref("matches", match.id), { status: "cancelled" });
}

// Also applies again after withdrawing: the request is overwritten.
export async function applyToMatch(match, { uid, name, level }) {
  requireConnection();
  requireUser(uid);
  await setDoc(ref("matches", match.id, "requests", uid), {
    applicantUID: uid,
    applicantName: name,
    applicantLevel: level,
    status: "pending",
    createdAt: serverTimestamp(),
    expireAt: expiry(match),
  });
}

// next: "withdrawn" by the applicant, "accepted" or "declined" by the
// creator. An accepted player's spot changes in the same batch.
export async function changeRequest(match, request, next) {
  requireConnection();
  const uid = request.applicantUID;
  const batch = writeBatch(db);
  if (next === "accepted" || request.status === "accepted") {
    const change = next === "accepted" ? accepting(match, uid) : removing(match, uid);
    if (!change) throw notAvailable();
    batch.update(ref("matches", match.id), change);
  }
  batch.update(ref("matches", match.id, "requests", uid), { status: next });
  await batch.commit();
}

async function deleteMatch(reference) {
  await deletePages(query(collection(reference, "requests"), limit(PAGE)));
  await deleteDoc(reference);
}

// MARK: Notifications
//
// Like the app, this browser is saved in pushDevices/{installation ID};
// the server (functions/) sends to it and sw.js shows the message.

const MESSAGING_URL = "https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging.js";
let messaging = null;
let deviceID = null;

async function loadMessaging() {
  if (messaging) return messaging;
  const sdk = await import(MESSAGING_URL);
  if (!await sdk.isSupported()) return null;
  const instance = sdk.getMessaging(app);
  sdk.onRegistered(instance, (id) => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    deviceID = id;
    setDoc(ref("pushDevices", id), { uid, updatedAt: serverTimestamp() }).catch(console.error);
  });
  messaging = { sdk, instance };
  return messaging;
}

export const pushSupported = async () => "serviceWorker" in navigator && "Notification" in window
  && await loadMessaging() !== null;

// The language is part of the address, so sw.js knows it.
export async function registerDevice() {
  const { sdk, instance } = await loadMessaging();
  await navigator.serviceWorker.register(`sw.js?lang=${language()}`);
  const serviceWorkerRegistration = await navigator.serviceWorker.ready;
  await sdk.register(instance, { serviceWorkerRegistration });
}

// Best effort: the server forgets devices it cannot reach.
export async function removeDevice() {
  if (!deviceID) return;
  const id = deviceID;
  deviceID = null;
  try {
    await deleteDoc(ref("pushDevices", id));
    await messaging.sdk.unregister(messaging.instance);
  } catch (error) {
    console.error(error);
  }
}

// MARK: Account deletion (same steps as AccountDeletionService)

export async function deleteAccount(password) {
  requireConnection();
  const user = auth.currentUser;
  const uid = user.uid;

  // 1. Verify the owner before anything is deleted.
  if (usesPassword()) {
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
    } catch (error) {
      if (["auth/wrong-password", "auth/invalid-credential"].includes(error.code)) {
        error.code = "app/wrong-password";
      }
      throw error;
    }
  } else {
    await reauthenticateWithPopup(user, googleProvider());
  }
  requireUser(uid);

  // 2. Remove the profile documents, keeping copies for a rollback.
  const references = ["users", "discoverProfiles", "coachProfiles", "userBlocks"]
    .map((name) => ref(name, uid));
  const copies = await Promise.all(references.map((reference) => getDocFromServer(reference)));
  requireUser(uid);
  const removal = writeBatch(db);
  references.forEach((reference) => removal.delete(reference));
  await removal.commit();

  // 3. The rest is too large for one batch. The rules let a player
  // delete declined requests only after the profile is gone.
  try {
    await deleteMatchData(uid);
    await deletePages(query(
      collection(db, "friendships"), where("uids", "array-contains", uid), limit(300),
    ));
    await deletePages(query(collection(db, "pushDevices"), where("uid", "==", uid), limit(PAGE)));
    await deleteUser(user);
  } catch (error) {
    const restore = writeBatch(db);
    copies.filter((copy) => copy.exists()).forEach((copy) => restore.set(copy.ref, copy.data()));
    await restore.commit();
    throw Object.assign(new Error(error.message), { code: "app/partly-deleted" });
  }
}

async function deletePages(source) {
  while (true) {
    const page = await getDocsFromServer(source);
    if (page.empty) return;
    const batch = writeBatch(db);
    page.docs.forEach((document) => batch.delete(document.ref));
    await batch.commit();
  }
}

async function deleteMatchData(uid) {
  const created = query(collection(db, "matches"), where("creatorUID", "==", uid), limit(PAGE));
  for (let page = await getDocsFromServer(created); !page.empty; page = await getDocsFromServer(created)) {
    for (const match of page.docs) await deleteMatch(match.ref);
  }

  const mine = query(collectionGroup(db, "requests"), where("applicantUID", "==", uid), limit(PAGE));
  for (let page = await getDocsFromServer(mine); !page.empty; page = await getDocsFromServer(mine)) {
    for (const request of page.docs) await deleteRequest(request.ref, uid);
  }
}

// Leaves an accepted spot first, then deletes the request.
async function deleteRequest(request, uid) {
  const matchRef = request.parent.parent;
  const match = (await getDocFromServer(matchRef)).data();
  if (match?.acceptedUIDs.includes(uid)) {
    const batch = writeBatch(db);
    batch.update(matchRef, {
      acceptedUIDs: match.acceptedUIDs.filter((id) => id !== uid),
      status: match.status === "full" ? "open" : match.status,
    });
    batch.update(request, { status: "withdrawn" });
    await batch.commit();
  }
  await deleteDoc(request);
}
