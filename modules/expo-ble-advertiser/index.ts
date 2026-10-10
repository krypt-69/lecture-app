import { requireNativeModule } from 'expo-modules-core';

const BleAdvertiser = requireNativeModule('BleAdvertiser');

export const startAdvertising = async (
  sessionId: string,
  courseCode: string,
  lecturerId: string
): Promise<void> => {
  return BleAdvertiser.startAdvertising(sessionId, courseCode, lecturerId);
};

export const stopAdvertising = async (): Promise<void> => {
  return BleAdvertiser.stopAdvertising();
};

export const isAdvertisingSupported = async (): Promise<boolean> => {
  return BleAdvertiser.isAdvertisingSupported();
};
