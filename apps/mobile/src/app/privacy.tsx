import * as Linking from 'expo-linking';
import React from 'react';
import { Button, Card, Screen, T } from '@/components/ui';
import { API_URL } from '@/lib/api';
import { colors } from '@/theme/tokens';

export default function Privacy() {
  return (
    <Screen>
      <Card>
        <T v="heading">What BagRally stores</T>
        <T>Guest scoring stays on this phone. If you sign in, we store your Apple or Google account identifier and the email they share (which may be an Apple private relay address).</T>
        <T>Match results you submit, including rounds, bag positions and approvals, are stored on our server.</T>
        <T>Public profiles and rankings are opt-in. We never ask for your exact location.</T>
        <T color={colors.inkSoft}>You can delete your account any time from Profile → Account & sign-in.</T>
      </Card>
      <Button label="Full privacy policy" kind="secondary" onPress={() => Linking.openURL(`${API_URL}/privacy`)} />
    </Screen>
  );
}
