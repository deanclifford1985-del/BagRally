import * as Linking from 'expo-linking';
import React from 'react';
import { Button, Card, Screen, T } from '@/components/ui';
import { API_URL } from '@/lib/api';

export default function Support() {
  return (
    <Screen>
      <Card>
        <T v="heading">Need help?</T>
        <T>Disputed result? Don't approve it — ask the other side to submit a correction. Corrections need both sides to reconfirm.</T>
        <T>To report a profile or match, use the report option on the match, or contact support.</T>
      </Card>
      <Button label="Open support page" kind="secondary" onPress={() => Linking.openURL(`${API_URL}/support`)} />
    </Screen>
  );
}
