import * as Haptics from 'expo-haptics';

let enabled = true;
export const setHapticsEnabled = (v: boolean) => {
  enabled = v;
};

/** Haptics respect the in-app setting. */
export const haptic = {
  tap: () => enabled && void Haptics.selectionAsync(),
  confirm: () => enabled && void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  success: () => enabled && void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  warn: () => enabled && void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
};
