import { graphql, type UserError } from '../api.ts';

/** A device that gets notifications: an installed admin app that allowed them (the notifier). */
export type PushDevice = {
  id: string;
  name: string;
  registeredAt: string;
  lastSentAt: string | null;
  lastFailedAt: string | null;
};

export type NotificationStatus = 'QUEUED' | 'HELD' | 'SENT' | 'FAILED' | 'EXPIRED' | 'NO_DEVICE' | 'REJECTED' | 'DUPLICATE' | 'WITHDRAWN';

/** A notification asked for, or the withdrawal of a group. */
export type NotificationKind = 'NOTIFICATION' | 'WITHDRAWAL';

export type Delivery = {
  channel: 'PUSH' | 'EMAIL';
  device: { id: string; name: string } | null;
  status: 'SENT' | 'FAILED' | 'GONE';
  at: string;
  error: string | null;
};

/** A notification a service asked for, and what became of it. */
export type Notification = {
  id: string;
  kind: NotificationKind;
  source: string;
  title: string;
  text: string | null;
  link: string | null;
  urgency: 'LOW' | 'NORMAL' | 'HIGH';
  /** The sender's group (without the source prefix), if it asked for one. */
  group: string | null;
  sticky: boolean;
  status: NotificationStatus;
  requestedAt: string;
  sentAt: string | null;
  reason: string | null;
  channels: NotificationChannels;
  deliveries: Delivery[];
};

export type Page<T> = {
  nodes: T[];
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
  totalCount: number;
};

export type NotificationSettings = { quietHoursStart: string | null; quietHoursEnd: string | null; timeZone: string };

/** How a notification reaches the owner (personal-hub contract/notifications.md, "Channels"). */
export type NotificationChannels = 'PUSH' | 'EMAIL' | 'PUSH_THEN_EMAIL' | 'BOTH';

/** The email settings: the address, why email can't go now (null: it can), the choices per sender. */
export type EmailSettings = {
  emailAddress: string | null;
  emailProblem: string | null;
  channelOverrides: { source: string; channels: NotificationChannels }[];
  senders: string[];
};

const DEVICE = 'id name registeredAt lastSentAt lastFailedAt';
const NOTIFICATION =
  'id kind source title text link urgency group sticky status requestedAt sentAt reason channels deliveries { channel device { id name } status at error }';
const SETTINGS = 'quietHoursStart quietHoursEnd timeZone';
const EMAIL_SETTINGS = 'emailAddress emailProblem channelOverrides { source channels } senders';
const ERRORS = 'userErrors { path code message }';

/** What the screen shows at once: the public key, the devices, the settings. */
export async function loadNotifier(token: string): Promise<{
  pushPublicKey: string;
  pushDevices: Page<PushDevice>;
  notificationSettings: NotificationSettings & EmailSettings;
}> {
  return graphql(
    token,
    `query Notifier { pushPublicKey pushDevices(first: 100) { nodes { ${DEVICE} } pageInfo { hasNextPage endCursor } totalCount } notificationSettings { ${SETTINGS} ${EMAIL_SETTINGS} } }`,
  );
}

type EmailPayload = { notificationSettings: EmailSettings | null; userErrors: UserError[] };

/** Sets (or, with null, clears) the address notifications are emailed to. */
export async function setNotificationEmail(token: string, address: string | null): Promise<EmailPayload> {
  const data = await graphql<{ setNotificationEmail: EmailPayload }>(
    token,
    `mutation SetNotificationEmail($input: NotificationEmailInput!) { setNotificationEmail(input: $input) { notificationSettings { ${EMAIL_SETTINGS} } ${ERRORS} } }`,
    { input: { address } },
  );
  return data.setNotificationEmail;
}

/** The channels for one sender from now on; null: as the sender asks. */
export async function setNotificationChannels(
  token: string,
  source: string,
  channels: NotificationChannels | null,
): Promise<EmailPayload> {
  const data = await graphql<{ setNotificationChannels: EmailPayload }>(
    token,
    `mutation SetNotificationChannels($input: NotificationChannelsInput!) { setNotificationChannels(input: $input) { notificationSettings { ${EMAIL_SETTINGS} } ${ERRORS} } }`,
    { input: { source, channels } },
  );
  return data.setNotificationChannels;
}

/** A test notification to the email address. */
export async function sendTestEmail(token: string): Promise<TestPayload> {
  const data = await graphql<{ sendTestNotification: TestPayload }>(
    token,
    `mutation SendTestEmail { sendTestNotification(byEmail: true) { notification { id } ${ERRORS} } }`,
  );
  return data.sendTestNotification;
}

/** The words for each choice of channels. */
export const CHANNELS_LABEL: Record<NotificationChannels, string> = {
  PUSH: 'Push only',
  EMAIL: 'Email only',
  PUSH_THEN_EMAIL: 'Push, then email if no device takes it',
  BOTH: 'Push and email',
};

/** What the email problem means for the owner; null when email can go. */
export function emailProblemText(problem: string | null, address: string | null): string | null {
  if (address === null) return 'No address: notifications are not emailed.';
  switch (problem) {
    case null:
      return null;
    case 'NOT_GRANTED':
    case 'NOT_CONNECTED':
    case 'CLIENT_MISSING':
      return 'No Gmail connection: connect "Gmail for notifications" (gmail.send) on the Connections screen and grant it to the notifier.';
    case 'FAILING':
      return 'The Gmail connection fails: connect it again on the Connections screen.';
    case 'MISSING_SCOPE':
      return 'The Gmail connection lacks gmail.send: connect it again with that scope.';
    case 'UNAVAILABLE':
      return 'The connections service did not answer; try again in a moment.';
    default:
      return `Email cannot go now: ${problem}.`;
  }
}

/** One delivery as the history shows it: by email, or to which device. */
export function deliveryText(delivery: Delivery): string {
  const to = delivery.channel === 'EMAIL' ? 'email' : (delivery.device?.name ?? 'removed device');
  return `${to}: ${delivery.status.toLowerCase()}${delivery.error !== null ? ` (${delivery.error})` : ''}`;
}

/** Newest first. */
export async function listNotifications(token: string, after: string | null): Promise<Page<Notification>> {
  const data = await graphql<{ notifications: Page<Notification> }>(
    token,
    `query Notifications($after: String) { notifications(first: 30, after: $after) { nodes { ${NOTIFICATION} } pageInfo { hasNextPage endCursor } totalCount } }`,
    { after },
  );
  return data.notifications;
}

type DeletePayload = { deletedId: string | null; userErrors: UserError[] };

/** Deletes one notification that has gone, for good (one still waiting is refused). */
export async function deleteNotification(token: string, id: string): Promise<DeletePayload> {
  const data = await graphql<{ deleteNotification: DeletePayload }>(
    token,
    `mutation DeleteNotification($id: ID!) { deleteNotification(id: $id) { deletedId ${ERRORS} } }`,
    { id },
  );
  return data.deleteNotification;
}

type ClearPayload = { removed: number; userErrors: UserError[] };

/** Deletes every notification that has gone, for good; the waiting ones stay. */
export async function clearNotificationHistory(token: string): Promise<ClearPayload> {
  const data = await graphql<{ clearNotificationHistory: ClearPayload }>(
    token,
    `mutation ClearNotificationHistory { clearNotificationHistory { removed ${ERRORS} } }`,
  );
  return data.clearNotificationHistory;
}

/** Still to go (queued, or held by quiet hours): not deleted. */
export const isWaiting = (status: NotificationStatus): boolean => status === 'QUEUED' || status === 'HELD';

type DevicePayload = { pushDevice: PushDevice | null; userErrors: UserError[] };

export async function registerPushDevice(
  token: string,
  device: { endpoint: string; p256dh: string; auth: string; name: string },
): Promise<DevicePayload> {
  const data = await graphql<{ registerPushDevice: DevicePayload }>(
    token,
    `mutation RegisterPushDevice($input: RegisterPushDeviceInput!) { registerPushDevice(input: $input) { pushDevice { ${DEVICE} } ${ERRORS} } }`,
    { input: device },
  );
  return data.registerPushDevice;
}

export async function unregisterPushDevice(token: string, id: string): Promise<DevicePayload> {
  const data = await graphql<{ unregisterPushDevice: DevicePayload }>(
    token,
    `mutation UnregisterPushDevice($id: ID!) { unregisterPushDevice(id: $id) { pushDevice { ${DEVICE} } ${ERRORS} } }`,
    { id },
  );
  return data.unregisterPushDevice;
}

type TestPayload = { notification: { id: string } | null; userErrors: UserError[] };

export async function sendTestNotification(token: string, deviceId: string | null): Promise<TestPayload> {
  const data = await graphql<{ sendTestNotification: TestPayload }>(
    token,
    `mutation SendTestNotification($deviceId: ID) { sendTestNotification(deviceId: $deviceId) { notification { id } ${ERRORS} } }`,
    { deviceId },
  );
  return data.sendTestNotification;
}

type SettingsPayload = { notificationSettings: NotificationSettings | null; userErrors: UserError[] };

export async function updateNotificationSettings(token: string, settings: NotificationSettings): Promise<SettingsPayload> {
  const data = await graphql<{ updateNotificationSettings: SettingsPayload }>(
    token,
    `mutation UpdateNotificationSettings($input: NotificationSettingsInput!) { updateNotificationSettings(input: $input) { notificationSettings { ${SETTINGS} } ${ERRORS} } }`,
    { input: settings },
  );
  return data.updateNotificationSettings;
}

// --- This device: the browser's push subscription -------------------------------------------

/** Where this browser stands: no Web Push at all, not asked yet, refused, or allowed. */
export type PushSupport = 'unsupported' | 'default' | 'denied' | 'granted';

export function pushSupport(): PushSupport {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

/** The id the notifier gave this device, kept with the endpoint it was registered for. */
const THIS_DEVICE = 'notifier-device';

type ThisDevice = { id: string; endpoint: string; name: string };

export function thisDevice(): ThisDevice | null {
  try {
    const stored = JSON.parse(localStorage.getItem(THIS_DEVICE) ?? 'null') as unknown;
    if (typeof stored === 'object' && stored !== null && 'id' in stored && 'endpoint' in stored && 'name' in stored) {
      const { id, endpoint, name } = stored as Record<string, unknown>;
      if (typeof id === 'string' && typeof endpoint === 'string' && typeof name === 'string') return { id, endpoint, name };
    }
  } catch {
    // a broken entry: as if none
  }
  return null;
}

function rememberThisDevice(device: ThisDevice | null) {
  if (device === null) localStorage.removeItem(THIS_DEVICE);
  else localStorage.setItem(THIS_DEVICE, JSON.stringify(device));
}

/** The VAPID public key (base64url) as the bytes PushManager.subscribe() wants. */
export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/** A subscription's key as the API takes it: base64url without padding. */
export function base64url(buffer: ArrayBuffer | null): string {
  if (buffer === null) return '';
  return btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

async function serviceWorker(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  return navigator.serviceWorker.ready;
}

/** Registers the subscription with the notifier, and remembers which device this is. */
async function register(token: string, subscription: PushSubscription, name: string): Promise<DevicePayload> {
  const payload = await registerPushDevice(token, {
    endpoint: subscription.endpoint,
    p256dh: base64url(subscription.getKey('p256dh')),
    auth: base64url(subscription.getKey('auth')),
    name,
  });
  if (payload.pushDevice !== null) {
    rememberThisDevice({ id: payload.pushDevice.id, endpoint: subscription.endpoint, name: payload.pushDevice.name });
  }
  return payload;
}

/**
 * "Allow notifications on this device": the browser asks the owner (this must follow a tap), the
 * push service gives a subscription for the platform's key, the notifier keeps it.
 */
export async function allowOnThisDevice(token: string, publicKey: string, name: string): Promise<DevicePayload | 'denied'> {
  if ((await Notification.requestPermission()) !== 'granted') return 'denied';
  const worker = await serviceWorker();
  const subscription =
    (await worker.pushManager.getSubscription()) ??
    (await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));
  return register(token, subscription, name);
}

/** "Turn off on this device": the notifier forgets it, and the browser drops the subscription. */
export async function turnOffOnThisDevice(token: string): Promise<DevicePayload | null> {
  const device = thisDevice();
  const worker = await serviceWorker();
  await (await worker.pushManager.getSubscription())?.unsubscribe();
  rememberThisDevice(null);
  return device === null ? null : unregisterPushDevice(token, device.id);
}

/** A new name for this device: registering the same subscription again updates it. */
export async function renameThisDevice(token: string, name: string): Promise<DevicePayload | null> {
  const subscription = await (await serviceWorker()).pushManager.getSubscription();
  return subscription === null ? null : register(token, subscription, name);
}

/**
 * On every start (the service worker can't call the API): when notifications are allowed and the
 * browser's subscription is not the one registered (it changed, or the app was reinstalled), it
 * registers again. Quietly does nothing anywhere else.
 */
export async function keepThisDeviceCurrent(token: string): Promise<void> {
  if (pushSupport() !== 'granted') return;
  const known = thisDevice();
  const worker = await serviceWorker();
  const subscription = await worker.pushManager.getSubscription();
  if (subscription === null) {
    rememberThisDevice(null);
    return;
  }
  if (known === null || known.endpoint !== subscription.endpoint) {
    await register(token, subscription, known?.name ?? defaultName());
  }
}

/** What a new device is called until the owner renames it. */
export function defaultName(): string {
  return /Android|iPhone|iPad/i.test(navigator.userAgent) ? 'Phone' : 'Computer';
}

/** The words for a notification's state on the screen. */
export const STATUS_LABEL: Record<NotificationStatus, string> = {
  QUEUED: 'Queued',
  HELD: 'Held (quiet hours)',
  SENT: 'Sent',
  FAILED: 'Failed',
  EXPIRED: 'Expired',
  NO_DEVICE: 'No device',
  REJECTED: 'Rejected',
  DUPLICATE: 'Duplicate',
  WITHDRAWN: 'Withdrawn',
};
