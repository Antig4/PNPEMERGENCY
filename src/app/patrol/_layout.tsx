/**
 * Patrol sub-route layout.
 *
 * NOTE: PatrolAuthProvider is mounted at the root _layout.tsx level.
 * IncomingCallModal is mounted here so the officer receives incoming citizen
 * calls anywhere within the patrol flow.
 */
import React from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { IncomingCallModal } from '../../components/patrol/IncomingCallModal';

export default function PatrolLayout() {
  return (
    <View style={{ flex: 1, backgroundColor: '#0F172A' }}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: '#0F172A' },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="dashboard" />
        <Stack.Screen name="incident/[id]" />
        <Stack.Screen name="map" />
        <Stack.Screen name="resolve/[id]" />
        <Stack.Screen name="history" />
      </Stack>
      <IncomingCallModal />
    </View>
  );
}
