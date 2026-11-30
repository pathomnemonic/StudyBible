import { useEffect, useState } from 'react';
import { TIP_PRODUCTS, TIP_PROMISE, TIP_URL, tipMode } from '../lib/tip';

const INTRO = 'Everything in this app is free, with no paywalls and nothing locked, and it always will be. If it has helped you and you would like to say thanks, you can leave a tip. It is entirely optional.';

/** "Leave a tip", in Settings only: a Ko-fi link on the web and Android, an In-App Purchase tip jar in the iOS app (see src/lib/tip.ts). */
export default function TipCard() {
  return tipMode() === 'store' ? <TipJar /> : (
    <div className="card" id="tip">
      <h2 className="card-title">Leave a tip</h2>
      <p className="small">{INTRO}</p>
      <p className="small">{TIP_PROMISE}</p>
      <a className="btn" href={TIP_URL} target="_blank" rel="noopener noreferrer">Leave a tip (opens Ko-fi)</a>
    </div>
  );
}

interface TipProduct { identifier: string; title: string; priceString: string; price: number }

/** The iOS tip jar. The purchase plugin is loaded here, on iOS only. If the App Store returns no tip products, nothing is shown. */
function TipJar() {
  const [products, setProducts] = useState<TipProduct[] | null>(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => {
    let live = true;
    import('@capgo/native-purchases')
      .then(({ NativePurchases, PURCHASE_TYPE }) => NativePurchases.getProducts({ productIdentifiers: [...TIP_PRODUCTS], productType: PURCHASE_TYPE.INAPP }))
      .then(({ products: p }) => { if (live) setProducts([...p].sort((a, b) => a.price - b.price)); })
      .catch(() => { if (live) setProducts([]); });
    return () => { live = false; };
  }, []);
  if (!products || !products.length) return null;
  const tip = async (id: string) => {
    setBusy(id); setMsg('');
    try {
      const { NativePurchases, PURCHASE_TYPE } = await import('@capgo/native-purchases');
      // a consumable: the purchase is finished at once, so the same tip can be given again later; it unlocks nothing
      await NativePurchases.purchaseProduct({ productIdentifier: id, productType: PURCHASE_TYPE.INAPP, quantity: 1 });
      setMsg('Thank you. Your tip helps keep this app free for everyone.');
    } catch (e) {
      const text = String((e as { message?: string })?.message ?? e ?? '');
      if (!/cancel/i.test(text)) setMsg('The tip did not go through, and you were not charged. You can try again later.');
    } finally { setBusy(''); }
  };
  return (
    <div className="card" id="tip">
      <h2 className="card-title">Leave a tip</h2>
      <p className="small">{INTRO} A tip is a one-time payment through the App Store. It unlocks nothing; everything stays free.</p>
      <p className="small">{TIP_PROMISE}</p>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        {products.map((p) => (
          <button key={p.identifier} type="button" className="btn" disabled={!!busy} aria-busy={busy === p.identifier} onClick={() => void tip(p.identifier)}>
            {p.title || 'Tip'} · {p.priceString}
          </button>
        ))}
      </div>
      {msg && <p className="small" role="status">{msg}</p>}
    </div>
  );
}
