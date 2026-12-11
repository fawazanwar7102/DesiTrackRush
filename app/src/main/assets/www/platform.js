/* Bridge to Android (with browser stand-ins), save data and the unlock economy. */
(function () {
  'use strict';
  const bridge = window.AndroidBridge || null;
  const DAY = 24 * 60 * 60 * 1000;
  const SAVE_KEY = 'desiTrackRush.save';
  const UNLOCK_COST = 500;
  const pending = {};
  let seq = 0;
  let browserAdFree = false;

  const Platform = {
    onAdFreeChanged: null,
    isAdFree: () => (bridge ? bridge.isAdFree() : browserAdFree),
    isTestMode: () => (bridge ? bridge.isTestMode() : true),
    /** Resolves true only if the rewarded ad was watched to completion. */
    rewarded() {
      if (Object.keys(pending).length) return Promise.resolve(false);
      const id = 'r' + (++seq);
      return new Promise((resolve) => {
        pending[id] = resolve;
        if (bridge) bridge.showRewarded(id);
        else window.UI.simulate('Rewarded Ad (browser stand-in)', 'Watch', (ok) => window.onRewardResult(id, ok));
      });
    },
    interstitial() { if (bridge && !this.isAdFree()) bridge.showInterstitial(); },
    banner(visible) { if (bridge) bridge.setBannerVisible(visible && !this.isAdFree()); },
    purchaseAdFree() {
      if (bridge) bridge.purchaseAdFree();
      else window.UI.simulate('TEST PURCHASE: Go Ad-Free for ₹250', 'Pay ₹250 (test)', (ok) => {
        if (ok) { browserAdFree = true; window.onAdFreeChanged(true); }
      });
    },
    resetTestPurchase() {
      if (bridge) bridge.resetTestPurchase();
      else { browserAdFree = false; window.onAdFreeChanged(false); }
    },
    vibrate(ms) {
      if (!Store.data.vibration) return;
      if (bridge) bridge.vibrate(ms);
      else if (navigator.vibrate) navigator.vibrate(ms);
    }
  };

  window.onRewardResult = (id, earned) => {
    const resolve = pending[id];
    delete pending[id];
    if (resolve) resolve(!!earned);
  };
  window.onAdFreeChanged = (owned) => { if (Platform.onAdFreeChanged) Platform.onAdFreeChanged(owned); };
  window.onBannerHeight = (px) => document.documentElement.style.setProperty('--banner', px + 'px');

  const defaults = () => ({
    rev: 0, coins: 0, keys: 3, best: 0, selected: 'biceps', unlocks: {}, dailyReadyAt: 0,
    gameOvers: 0, music: true, sound: true, vibration: true
  });

  function parse(text) {
    try { const v = JSON.parse(text); return v && typeof v === 'object' ? v : null; } catch (e) { return null; }
  }

  const defaultCharacter = () => window.CHARACTERS.find((c) => c.free) || window.CHARACTERS[0];
  const byId = (id) => window.CHARACTERS.find((c) => c.id === id);

  const Store = {
    data: defaults(),
    DAY,
    UNLOCK_COST,
    load() {
      let local = null;
      try { local = parse(localStorage.getItem(SAVE_KEY)); } catch (e) { /* storage unavailable */ }
      const native = bridge ? parse(bridge.loadData()) : null;
      // Use whichever copy was written most recently.
      const best = [local, native].filter(Boolean).sort((a, b) => (b.rev || 0) - (a.rev || 0))[0];
      this.data = Object.assign(defaults(), best || {});
      this.refresh();
    },
    save() {
      this.data.rev++;
      const text = JSON.stringify(this.data);
      try { localStorage.setItem(SAVE_KEY, text); } catch (e) { /* storage unavailable */ }
      if (bridge) bridge.saveData(text);
    },
    character: byId,
    selected() { return byId(this.data.selected) || defaultCharacter(); },
    isUnlocked(def) {
      return !!def.free || Platform.isAdFree() || (this.data.unlocks[def.id] || 0) > Date.now();
    },
    timeLeft(def) { return Math.max(0, (this.data.unlocks[def.id] || 0) - Date.now()); },
    unlockFor24h(def) {
      this.data.unlocks[def.id] = Date.now() + DAY;
      this.data.selected = def.id;
      this.save();
    },
    buyUnlock(def) {
      if (this.data.coins < UNLOCK_COST) return false;
      this.data.coins -= UNLOCK_COST;
      this.unlockFor24h(def);
      return true;
    },
    /** Drops expired passes and falls back to the free character. Returns true if anything changed. */
    refresh() {
      let changed = false;
      for (const id of Object.keys(this.data.unlocks)) {
        if (this.data.unlocks[id] <= Date.now()) { delete this.data.unlocks[id]; changed = true; }
      }
      const current = byId(this.data.selected);
      if (!current || !this.isUnlocked(current)) {
        this.data.selected = defaultCharacter().id;
        changed = true;
      }
      if (changed) this.save();
      return changed;
    }
  };

  window.Platform = Platform;
  window.Store = Store;
})();
