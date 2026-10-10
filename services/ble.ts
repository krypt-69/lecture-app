import { BleManager, State, BleError } from 'react-native-ble-plx';
import {
  startAdvertising as nativeStartAdvertising,
  stopAdvertising as nativeStopAdvertising,
  isAdvertisingSupported,
} from '../modules/expo-ble-advertiser';

const manager = new BleManager();

export const SERVICE_UUID = '12345678-1234-1234-1234-123456789012';

export const generateId = (length = 8): string => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};

export const generateSessionId = (): string => {
  return `${generateId(4)}-${generateId(4)}-${generateId(4)}`;
};

export const checkBluetoothState = (): Promise<State> => {
  return manager.state();
};

export const onBluetoothStateChange = (
  callback: (state: State) => void
): { remove: () => void } => {
  return manager.onStateChange(callback, true);
};

export const startAdvertising = async (
  sessionId: string,
  courseCode: string,
  lecturerId: string
): Promise<void> => {
  const supported = await isAdvertisingSupported();
  if (!supported) throw new Error('BLE advertising not supported');
  await nativeStartAdvertising(sessionId, courseCode, lecturerId);
};

export const stopAdvertising = async (): Promise<void> => {
  await nativeStopAdvertising();
};

export interface StudentPacket {
  studentId: string;
  sessionId: string;
  deviceId: string;
}

export const startScanningForStudents = (
  expectedSessionShortId: string,
  onStudent: (packet: StudentPacket) => void,
  onError: (error: BleError) => void
): void => {
  // Short session id = first 4 chars without dashes
  const shortSession = expectedSessionShortId.replace(/-/g, '').substring(0, 4);

  manager.startDeviceScan(
    null,
    { allowDuplicates: false },
    (error, device) => {
      if (error) { onError(error); return; }
      if (!device) return;

      const serviceData = device.serviceData;
      if (!serviceData) return;

      // Check all service data keys for our UUID
      const keys = Object.keys(serviceData);
      for (const key of keys) {
        if (!key.toLowerCase().includes('12345678')) continue;

        try {
          const decoded = atob(serviceData[key]);
          // Student packet format: STUDENTID|SESSIONSHORT
          if (!decoded.includes('|')) continue;
          const parts = decoded.split('|');
          if (parts.length < 2) continue;
          const [studentId, sessionShort] = parts;
          if (sessionShort !== shortSession) continue;

          onStudent({
            studentId,
            sessionId: expectedSessionShortId,
            deviceId: device.id,
          });
          break;
        } catch {}
      }
    }
  );
};

export const stopScanning = (): void => {
  manager.stopDeviceScan();
};

export const destroyBLEManager = (): void => {
  manager.destroy();
};

export { manager };
