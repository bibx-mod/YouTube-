import re

with open('/public/assets/aistudio/hii_02da6be1.html', 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Remove ad scripts and meta tags
content = re.sub(r'<script data-cfasync="false" src="https://afders\.org/1/fd1d0daa61a00343e512333f5d6fc30f"></script>', '', content)
content = re.sub(r'<script src="https://quge5\.com/88/tag\.min\.js"[^>]*></script>', '', content)
content = re.sub(r'<meta name="monetag" content="[^"]+">', '', content)
content = re.sub(r'<link rel="me" href="https://www\.blogger\.com[^"]+" />', '', content)
content = re.sub(r'<meta name=\'google-adsense-platform-account\'[^>]*/>', '', content)
content = re.sub(r'<meta name=\'google-adsense-platform-domain\'[^>]*/>', '', content)
content = re.sub(r'<script data-cfasync="false" src="https://bicea\.org/14/35ed63d981d36d1e9d9a7791cacedd87"[^>]*></script>', '', content)

# 2. Make renderAdBanner return empty string
content = re.sub(
    r'function renderAdBanner\(key, width, height, label = \'\'\) \{.*?\}',
    'function renderAdBanner(key, width, height, label = \'\') { return \'\'; }',
    content,
    flags=re.DOTALL
)

# 3. Update cooldown constants and spin max
content = content.replace('GAME_COOLDOWN_MS = 12 * 60 * 60 * 1000;', 'GAME_COOLDOWN_MS = 0;')
content = content.replace('FEED_VIDEO_COOLDOWN_MS = 12 * 60 * 60 * 1000;', 'FEED_VIDEO_COOLDOWN_MS = 0;')
content = content.replace('SPIN_WINDOW_MS = 12 * 60 * 60 * 1000;', 'SPIN_WINDOW_MS = 0;')
content = content.replace('SPIN_MAX_PER_WINDOW = 5;', 'SPIN_MAX_PER_WINDOW = 999999;')
content = content.replace('SPIN_PRIZES = [5, 10, 15, 25, 8, 12, 20, 18];', 'SPIN_PRIZES = [50, 25, 50, 25, 30, 40, 35, 45];')

# 4. Update Mini Games reward range to 100 Coins
content = content.replace("rewardRange: '25 Coins'", "rewardRange: '100 Coins'")
content = content.replace("rewardRange: '20–30 Coins'", "rewardRange: '100 Coins'")
content = content.replace("rewardRange: '15–30 Coins'", "rewardRange: '100 Coins'")
content = content.replace("rewardRange: '20–35 Coins'", "rewardRange: '100 Coins'")
content = content.replace("rewardRange: '15–25 Coins'", "rewardRange: '100 Coins'")
content = content.replace("rewardRange: '30 Coins'", "rewardRange: '100 Coins'")
content = content.replace("rewardRange: '40 Coins'", "rewardRange: '100 Coins'")
content = content.replace("rewardRange: '35 Coins'", "rewardRange: '100 Coins'")
content = content.replace("rewardRange: '50 Coins'", "rewardRange: '100 Coins'")
content = content.replace("rewardRange: '15 Coins'", "rewardRange: '100 Coins'")
content = content.replace("rewardRange: '25 Coins'", "rewardRange: '100 Coins'")

# 5. In showGameCompleteUI, force 100 coins and credit directly without Ad Gate
old_game_complete = '''    function showGameCompleteUI(gameMeta, coinsRaw, detailMsg = '') {
      const coins = Math.max(10, Math.min(50, Math.round(Number(coinsRaw) || 20)));
      const stage = $('#mg-stage'); if (!stage) return;
      if (activeGameCleanup) { try { activeGameCleanup(); } catch {} activeGameCleanup = null; }
      let claimedLock = false;
      stage.innerHTML = `
        <div class="text-center py-6 px-3">
          <div class="w-16 h-16 mx-auto rounded-2xl bg-brand-100 dark:bg-brand-900/40 text-brand-600 flex items-center justify-center text-3xl mb-3"><i class="fa-solid fa-trophy"></i></div>
          <h4 class="text-lg font-extrabold text-brand-700 dark:text-brand-400">Game Completed!</h4>
          ${detailMsg ? `<p class="text-xs text-gray-500 mt-1">${esc(detailMsg)}</p>` : ''}
          <div class="my-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 text-amber-800 dark:text-amber-300 font-extrabold text-base"><i class="fa-solid fa-coins text-amber-500"></i> +${coins} Coins Ready</div>
          <p class="text-[11px] text-gray-500 mb-4">Watch the Adsterra reward ad to collect your ${coins} coins (12-hour cooldown starts after collecting).</p>
          <button type="button" id="mg-claim-btn" class="btn-primary w-full sm:w-auto"><i class="fa-solid fa-rectangle-ad"></i> Watch Ad & Collect ${coins} Coins</button>
        </div>
      `;
      $('#mg-claim-btn').addEventListener('click', async () => {
        if (claimedLock) return;
        const rem = getGameCooldownRemaining(gameMeta.id);
        if (rem > 0) return toast(`${gameMeta.title} is on 12-hour cooldown (${fmtCooldown(rem)} left).`, 'warning');
        claimedLock = true;
        const ok = await runRewardAdGate({ title: `Collect ${coins} Game Coins`, subtitle: `${gameMeta.title} — Reward Verification`, badgeText: `+${coins} Coins`, actionLabel: `Collect ${coins} Coins`, seconds: REWARD_AD_SECONDS });
        if (!ok) { claimedLock = false; return toast('Ad was closed before finishing. Coins were NOT collected!', 'warning'); }
        try {
          await creditRewardCoins(coins, 'mini_game_reward', `Mini Game: ${gameMeta.title}`, gameMeta.id);
          state.gameCooldowns[gameMeta.id] = Date.now();
          saveLocalGameCooldowns(state.user.uid, state.gameCooldowns);
          state.gamesPlayedCount += 1; state.gamesCoinsEarned += coins;
          toast(`🎉 Collected ${coins} Coins! ${gameMeta.title} unlocks again in 12 hours.`, 'success');
          if (state.currentPage === 'games') renderGamesPage($('#page-container'));
        } catch (err) { claimedLock = false; toast(err.message || 'Could not credit game coins.', 'error'); }
      });
    }'''

new_game_complete = '''    function showGameCompleteUI(gameMeta, coinsRaw, detailMsg = '') {
      const coins = 100;
      const stage = $('#mg-stage'); if (!stage) return;
      if (activeGameCleanup) { try { activeGameCleanup(); } catch {} activeGameCleanup = null; }
      let claimedLock = false;
      stage.innerHTML = `
        <div class="text-center py-6 px-3">
          <div class="w-16 h-16 mx-auto rounded-2xl bg-brand-100 dark:bg-brand-900/40 text-brand-600 flex items-center justify-center text-3xl mb-3"><i class="fa-solid fa-trophy"></i></div>
          <h4 class="text-lg font-extrabold text-brand-700 dark:text-brand-400">Game Completed!</h4>
          ${detailMsg ? `<p class="text-xs text-gray-500 mt-1">${esc(detailMsg)}</p>` : ''}
          <div class="my-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 text-amber-800 dark:text-amber-300 font-extrabold text-base"><i class="fa-solid fa-coins text-amber-500"></i> +${coins} Coins Ready</div>
          <p class="text-[11px] text-gray-500 mb-4">Click below to instantly collect your ${coins} coins with zero limits or cooldowns!</p>
          <button type="button" id="mg-claim-btn" class="btn-primary w-full sm:w-auto"><i class="fa-solid fa-coins"></i> Collect ${coins} Coins</button>
        </div>
      `;
      $('#mg-claim-btn').addEventListener('click', async () => {
        if (claimedLock) return;
        claimedLock = true;
        try {
          await creditRewardCoins(coins, 'mini_game_reward', `Mini Game: ${gameMeta.title}`, gameMeta.id);
          state.gamesPlayedCount += 1; state.gamesCoinsEarned += coins;
          toast(`🎉 Collected ${coins} Coins! Play again anytime.`, 'success');
          if (state.currentPage === 'games') renderGamesPage($('#page-container'));
        } catch (err) { claimedLock = false; toast(err.message || 'Could not credit game coins.', 'error'); }
      });
    }'''

if old_game_complete in content:
    content = content.replace(old_game_complete, new_game_complete)

# 6. In openSpinWinModal, collect directly without Ad Gate
old_spin_collect = '''      if (collectBtn) collectBtn.addEventListener('click', async () => {
        if (collectedLock || !wonCoins) return;
        const q = getSpinQuotaInfo();
        if (q.left <= 0) return toast(`Spin limit reached! Next spin opens in ${fmtCooldown(q.nextResetMs)}.`, 'warning');
        collectedLock = true;
        const prizeToClaim = wonCoins;
        const adOk = await runRewardAdGate({
          title: `Collect ${prizeToClaim} Spin & Win Coins`,
          subtitle: 'Watch the Adsterra reward ad to collect your spin prize',
          badgeText: `+${prizeToClaim} Coins`,
          actionLabel: `Collect ${prizeToClaim} Coins`,
          seconds: REWARD_AD_SECONDS
        });
        if (!adOk) {
          collectedLock = false;
          return toast('Ad closed before finishing. Coins were NOT collected!', 'warning');
        }
        try {
          await creditRewardCoins(prizeToClaim, 'spin_win_reward', `Spin & Win Wheel Prize (+${prizeToClaim} Coins)`, `spin_${Date.now()}`);
          const nowMs = Date.now();
          state.spinHistory = [...(state.spinHistory || []), nowMs].filter(ms => nowMs - ms < SPIN_WINDOW_MS);
          saveLocalSpinHistory(state.user.uid, state.spinHistory);
          toast(`🎡 +${prizeToClaim} Coins added to your wallet!`, 'success');
        } catch (err) {
          toast(err.message || 'Could not credit Spin & Win coins.', 'error');
        }
      });'''

new_spin_collect = '''      if (collectBtn) collectBtn.addEventListener('click', async () => {
        if (collectedLock || !wonCoins) return;
        collectedLock = true;
        const prizeToClaim = wonCoins;
        try {
          await creditRewardCoins(prizeToClaim, 'spin_win_reward', `Spin & Win Wheel Prize (+${prizeToClaim} Coins)`, `spin_${Date.now()}`);
          toast(`🎡 +${prizeToClaim} Coins added to your wallet!`, 'success');
          window.closeModal();
        } catch (err) {
          collectedLock = false;
          toast(err.message || 'Could not credit Spin & Win coins.', 'error');
        }
      });'''

if old_spin_collect in content:
    content = content.replace(old_spin_collect, new_spin_collect)

# Update spin result message to say collect directly
content = content.replace("resBox.innerHTML = `<div class=\"text-xs font-bold text-amber-800 dark:text-amber-300\">🎉 Congratulations! You Won</div><div class=\"text-2xl font-black text-brand-700 dark:text-brand-400 mt-0.5\">+${wonCoins} Coins</div><div class=\"text-[11px] text-amber-700 dark:text-amber-200 mt-0.5\">Watch the Adsterra Reward Ad below to collect your ${wonCoins} coins!</div>`;", "resBox.innerHTML = `<div class=\"text-xs font-bold text-amber-800 dark:text-amber-300\">🎉 Congratulations! You Won</div><div class=\"text-2xl font-black text-brand-700 dark:text-brand-400 mt-0.5\">+${wonCoins} Coins</div><div class=\"text-[11px] text-amber-700 dark:text-amber-200 mt-0.5\">Click below to instantly collect your ${wonCoins} coins!</div>`;")
content = content.replace("collectLbl.textContent = `Watch Ad & Collect ${wonCoins} Coins`;", "collectLbl.textContent = `Collect ${wonCoins} Coins Instantly`;")

# 7. In openTaskDetail, remove 10s wait gate and open renderTaskContentModal directly
old_task_gate = '''        if (canSubmit) {
          let secondsLeft = 10;
          openModal(`<div class="p-5 sm:p-6"><div class="flex items-start justify-between gap-3 mb-3"><div class="min-w-0"><div class="text-[10px] font-bold text-brand-600 uppercase">Preparing Your Task</div><h3 class="font-extrabold text-base truncate">${esc(task.title)}</h3></div><button onclick="window.closeModal()" class="w-8 h-8 rounded-full bg-gray-50 dark:bg-gray-700 text-gray-500 flex-shrink-0"><i class="fa-solid fa-xmark"></i></button></div><div class="p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 mb-4"><div class="flex justify-between text-xs font-bold text-amber-800 dark:text-amber-300 mb-2"><span><i class="fa-solid fa-hourglass-half mr-1.5"></i>Unlocking task in <span id="gate-seconds">${secondsLeft}</span>s…</span><span class="px-2 py-0.5 rounded-full bg-white dark:bg-gray-800 text-brand-700 text-[10px]">Reward: ${fmtCoins(task.rewardCoins)} c</span></div><div class="w-full bg-amber-200/70 rounded-full h-2 overflow-hidden"><div id="gate-progress" class="bg-brand-600 h-2 rounded-full transition-all duration-1000" style="width:0%;"></div></div></div><div class="space-y-3 bg-gray-50 dark:bg-gray-900/60 p-3 rounded-xl border"><div>${renderAdBanner(AD_SMALL_KEY, 320, 50, 'Ad 1')}</div><div class="grid sm:grid-cols-2 gap-3 justify-items-center"><div>${renderAdBanner(AD_RECT_KEY, 300, 250, 'Ad 2')}</div><div>${renderAdBanner(AD_RECT_KEY, 300, 250, 'Ad 3')}</div></div><div>${renderAdBanner(AD_SMALL_KEY, 320, 50, 'Ad 4')}</div></div><div class="mt-4"><button id="gate-continue-btn" disabled class="btn-primary w-full"><i class="fa-solid fa-lock"></i><span id="gate-btn-text">Please wait ${secondsLeft}s…</span></button></div></div>`, true);
          const continueBtn = $('#gate-continue-btn'), secEl = $('#gate-seconds'), progEl = $('#gate-progress'), btnTextEl = $('#gate-btn-text');
          if (continueBtn) continueBtn.addEventListener('click', () => { if (secondsLeft <= 0) renderTaskContentModal(); });
          taskGateTimer = setInterval(() => {
            secondsLeft -= 1;
            if (progEl) progEl.style.width = Math.min(100, Math.round(((10 - Math.max(0, secondsLeft)) / 10) * 100)) + '%';
            if (secondsLeft > 0) { if (secEl) secEl.textContent = secondsLeft; if (btnTextEl) btnTextEl.textContent = `Please wait ${secondsLeft}s…`; }
            else { clearInterval(taskGateTimer); taskGateTimer = null; if (secEl) secEl.textContent = '0'; if (continueBtn) { continueBtn.disabled = false; continueBtn.innerHTML = `<i class="fa-solid fa-circle-check"></i><span>Complete Your Task</span><i class="fa-solid fa-arrow-right"></i>`; } }
          }, 1000);
        } else renderTaskContentModal();'''

new_task_gate = '''        renderTaskContentModal();'''

if old_task_gate in content:
    content = content.replace(old_task_gate, new_task_gate)

# 8. In likeFeedPost, credit coins directly without Ad Gate
old_like_post = '''    window.likeFeedPost = async (postId) => {
      if (!state.user) return;
      if (state.likedPostIds.has(postId)) return toast('Already liked & collected coins for this post.', 'info');
      const likeDocId = `${postId}_${state.user.uid}`;
      try { const ex = await getDoc(doc(db, 'newsFeedLikes', likeDocId)); if (ex.exists()) { state.likedPostIds.add(postId); renderFeedList(); return toast('Already liked this post.', 'info'); } } catch {}
      const adOk = await runRewardAdGate({ title: `Like Post & Collect ${FEED_LIKE_COINS} Coins`, subtitle: 'Watch the Adsterra reward ad to collect your 25 coins', badgeText: `+${FEED_LIKE_COINS} Coins`, actionLabel: `Collect ${FEED_LIKE_COINS} Coins`, seconds: REWARD_AD_SECONDS });
      if (!adOk) return toast('Ad not completed! Like cancelled and coins NOT collected.', 'warning');
      try {
        await setDoc(doc(db, 'newsFeedLikes', likeDocId), { postId, uid: state.user.uid, rewardCoins: FEED_LIKE_COINS, createdAt: serverTimestamp() });
        await creditRewardCoins(FEED_LIKE_COINS, 'feed_like_reward', `Liked News Feed post`, postId);
        try { await updateDoc(doc(db, 'newsFeedPosts', postId), { likesCount: increment(1) }); } catch {}
        state.likedPostIds.add(postId);
        const post = state.feedPosts.find(p => p.id === postId); if (post) post.likesCount = (Number(post.likesCount) || 0) + 1;
        renderFeedList(); toast(`❤️ Liked! +${FEED_LIKE_COINS} Coins added to your wallet.`, 'success');
      } catch (err) { toast(err.message || 'Could not complete like reward.', 'error'); }
    };'''

new_like_post = '''    window.likeFeedPost = async (postId) => {
      if (!state.user) return;
      const likeDocId = `${postId}_${state.user.uid}_${Date.now()}`;
      try {
        await setDoc(doc(db, 'newsFeedLikes', likeDocId), { postId, uid: state.user.uid, rewardCoins: FEED_LIKE_COINS, createdAt: serverTimestamp() });
        await creditRewardCoins(FEED_LIKE_COINS, 'feed_like_reward', `Liked News Feed post`, postId);
        try { await updateDoc(doc(db, 'newsFeedPosts', postId), { likesCount: increment(1) }); } catch {}
        state.likedPostIds.add(postId);
        const post = state.feedPosts.find(p => p.id === postId); if (post) post.likesCount = (Number(post.likesCount) || 0) + 1;
        renderFeedList(); toast(`❤️ Liked! +${FEED_LIKE_COINS} Coins added to your wallet.`, 'success');
      } catch (err) { toast(err.message || 'Could not complete like reward.', 'error'); }
    };'''

if old_like_post in content:
    content = content.replace(old_like_post, new_like_post)

with open('/index.html', 'w', encoding='utf-8') as f:
    f.write(content)

print("Successfully generated ad-free, cooldown-free, infinite spin/game/like version into /index.html")
