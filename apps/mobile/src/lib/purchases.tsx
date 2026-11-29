import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useIAP, type Purchase } from 'expo-iap';
import { PURCHASABLE_PRODUCT_IDS, SKINS, type SkinId } from '@/theme/skins';
import { useApp } from './store';
import { haptic } from './haptics';

/**
 * Skin purchases: nine $0.99 non-consumable StoreKit products. Ownership comes
 * from the App Store (purchase + Restore Purchases); we cache it locally so
 * owned skins work offline. Skins are cosmetic and do not depend on a BagRally
 * account, so guests can buy them too.
 */
interface PurchaseCtx {
  connected: boolean;
  priceFor: (skinId: SkinId) => string;
  buy: (skinId: SkinId) => Promise<void>;
  restore: () => Promise<number>;
  pending: SkinId | null;
  error: string | null;
}

const Ctx = createContext<PurchaseCtx | null>(null);
const skinForProduct = (productId: string) => SKINS.find((s) => s.productId === productId)?.id;

export function PurchaseProvider({ children }: { children: React.ReactNode }) {
  const { settings, updateSettings } = useApp();
  const [pending, setPending] = useState<SkinId | null>(null);
  const [error, setError] = useState<string | null>(null);

  const grant = useCallback(
    (purchases: Purchase[]) => {
      const ids = purchases.map((p) => skinForProduct(p.productId)).filter((x): x is SkinId => !!x);
      if (ids.length === 0) return 0;
      const owned = Array.from(new Set([...settings.ownedSkins, ...ids, 'pro-tour' as SkinId]));
      if (owned.length !== settings.ownedSkins.length) updateSettings({ ownedSkins: owned });
      return ids.length;
    },
    [settings.ownedSkins, updateSettings],
  );

  const iap = useIAP({
    onPurchaseSuccess: async (purchase) => {
      grant([purchase]);
      const skin = skinForProduct(purchase.productId);
      // Non-consumable: finish so StoreKit stops re-delivering it.
      await iap.finishTransaction({ purchase, isConsumable: false }).catch(() => undefined);
      if (skin) updateSettings({ skin, ownedSkins: Array.from(new Set([...settings.ownedSkins, skin])) });
      setPending(null);
      haptic.success();
    },
    onPurchaseError: (e) => {
      setPending(null);
      if (String(e.code).includes('cancel')) return;
      setError(e.message);
    },
    onError: (e) => setError(e.message),
  });

  useEffect(() => {
    if (!iap.connected) return;
    void iap.fetchProducts({ skus: PURCHASABLE_PRODUCT_IDS, type: 'in-app' });
    void iap.getAvailablePurchases(); // silently re-sync entitlements on launch
  }, [iap.connected]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    grant(iap.availablePurchases);
  }, [iap.availablePurchases]); // eslint-disable-line react-hooks/exhaustive-deps

  const priceFor = useCallback(
    (skinId: SkinId) => {
      const s = SKINS.find((x) => x.id === skinId)!;
      if (!s.productId) return 'Included';
      return iap.products.find((p) => p.id === s.productId)?.displayPrice ?? s.priceFallback;
    },
    [iap.products],
  );

  const buy = useCallback(
    async (skinId: SkinId) => {
      const s = SKINS.find((x) => x.id === skinId);
      if (!s?.productId) return;
      setError(null);
      setPending(skinId);
      try {
        await iap.requestPurchase({ type: 'in-app', request: { apple: { sku: s.productId } } });
      } catch (e) {
        setPending(null);
        setError((e as Error).message);
      }
    },
    [iap],
  );

  const restore = useCallback(async () => {
    setError(null);
    await iap.restorePurchases();
    await iap.getAvailablePurchases();
    return grant(iap.availablePurchases);
  }, [iap, grant]);

  const value = useMemo(() => ({ connected: iap.connected, priceFor, buy, restore, pending, error }), [iap.connected, priceFor, buy, restore, pending, error]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePurchases() {
  const c = useContext(Ctx);
  if (!c) throw new Error('usePurchases outside PurchaseProvider');
  return c;
}
