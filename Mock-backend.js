(function () {
  const STORAGE_KEY = "lasbit_mock_db_v2";
  const MAX_SUBSCRIBERS = 10;

  const PLANS = {
    1: { id: 1, name: "Plan 1 — Starter", gb: 3, annualFee: 195 },
    2: { id: 2, name: "Plan 2 — Standard", gb: 5, annualFee: 300 },
    3: { id: 3, name: "Plan 3 — Power", gb: 10, annualFee: 600 }
  };

  function addDays(isoDate, days) {
    const d = new Date(isoDate);
    d.setDate(d.getDate() + days);
    return d.toISOString();
  }

  function formatShortDate(isoDate) {
    return new Date(isoDate).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric"
    });
  }

  function seedDatabase() {
    const now = new Date().toISOString();
    return {
      sessionEmail: null,
      users: {
        // Owner / Admin account (separate from the 10-subscriber test cap)
        "owner@lasbit.gh": {
          name: "Lasbit Founder",
          email: "owner@lasbit.gh",
          phone: "024 000 0001",
          network: "MTN Ghana",
          role: "admin",
          deletedAt: null,
          provider: "email",
          planId: 3,
          cycleDay: 1,
          cyclesRemaining: 12,
          cycleStartedAt: now,
          cycleExpiresAt: addDays(now, 30),
          history: []
        },
        // Sample Subscriber #1
        "kofi.mensah@email.com": {
          name: "Kofi Mensah",
          email: "kofi.mensah@email.com",
          phone: "024 123 4567",
          network: "MTN Ghana",
          role: "subscriber",
          deletedAt: null,
          provider: "email",
          planId: 2,
          cycleDay: 12,
          cyclesRemaining: 11,
          cycleStartedAt: addDays(now, -12),
          cycleExpiresAt: addDays(now, 18),
          history: [
            { date: formatShortDate(addDays(now, -12)), desc: "Cycle 1 Delivery (5 GB — 30-Day Expiry)", amount: "Prepaid", status: "Delivered", cls: "ok" },
            { date: formatShortDate(addDays(now, -12)), desc: "Annual Plan 2 Payment (Hubtel MoMo)", amount: "GHS 300.00", status: "Paid", cls: "ok" }
          ]
        },
        // Sample Subscriber #2
        "mary.asamoah@email.com": {
          name: "Mary Asamoah",
          email: "mary.asamoah@email.com",
          phone: "020 555 0194",
          network: "Telecel Ghana",
          role: "subscriber",
          deletedAt: null,
          provider: "google",
          planId: 3,
          cycleDay: 4,
          cyclesRemaining: 12,
          cycleStartedAt: addDays(now, -4),
          cycleExpiresAt: addDays(now, 26),
          history: [
            { date: formatShortDate(addDays(now, -4)), desc: "Cycle 1 Delivery (10 GB — 30-Day Expiry)", amount: "Prepaid", status: "Delivered", cls: "ok" },
            { date: formatShortDate(addDays(now, -4)), desc: "Annual Plan 3 Payment (Hubtel Card)", amount: "GHS 600.00", status: "Paid", cls: "ok" }
          ]
        }
      }
    };
  }

  function loadDb() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seeded = seedDatabase();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
        return seeded;
      }
      return JSON.parse(raw);
    } catch {
      return seedDatabase();
    }
  }

  function saveDb(db) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  }

  function activeSubscriberCount(db) {
    return Object.values(db.users).filter(
      (u) => u.role === "subscriber" && !u.deletedAt
    ).length;
  }

  function buildPayload(user) {
    const plan = PLANS[user.planId] || PLANS[2];
    const now = Date.now();
    const expMs = new Date(user.cycleExpiresAt).getTime();
    const daysLeft = Math.max(0, Math.ceil((expMs - now) / (1000 * 60 * 60 * 24)));
    const cycleDay = Math.min(30, Math.max(1, 30 - daysLeft));
    const progressPct = Math.round((cycleDay / 30) * 100);

    return {
      loggedIn: true,
      name: user.name,
      email: user.email,
      phone: user.phone,
      network: user.network,
      role: user.role, // Mock only; real RBAC must happen on a backend server
      planId: plan.id,
      planName: plan.name,
      annualFee: plan.annualFee,
      gb: plan.gb,
      cycleDay,
      cyclesRemaining: user.cyclesRemaining,
      daysLeft,
      progressPct,
      expiryDateText: formatShortDate(user.cycleExpiresAt),
      history: user.history || []
    };
  }

  window.LasbitBackend = {
    maxSubscribers: MAX_SUBSCRIBERS,

    getCounts() {
      const db = loadDb();
      const active = activeSubscriberCount(db);
      return { activeSubscribers: active, maxSubscribers: MAX_SUBSCRIBERS, spotsLeft: MAX_SUBSCRIBERS - active };
    },

    async signup(input) {
      const db = loadDb();
      const email = (input.email || "").trim().toLowerCase();
      if (!email) return { ok: false, error: "Email is required." };

      const existing = db.users[email];
      if (!existing && activeSubscriberCount(db) >= MAX_SUBSCRIBERS) {
        return { ok: false, error: `Mock limit reached (${MAX_SUBSCRIBERS} active subscribers). Delete a test account first.` };
      }

      const plan = PLANS[input.planId] || PLANS[2];
      const now = new Date().toISOString();
      const today = formatShortDate(now);

      const user = {
        name: input.name || "Subscriber",
        email,
        phone: input.phone || "",
        network: input.network || "MTN Ghana",
        role: existing && existing.role === "admin" ? "admin" : "subscriber",
        deletedAt: null,
        provider: "email",
        planId: plan.id,
        cycleDay: 1,
        cyclesRemaining: 12,
        cycleStartedAt: now,
        cycleExpiresAt: addDays(now, 30),
        history: [
          { date: today, desc: `Cycle 1 Delivery (${plan.gb} GB — 30-Day Expiry)`, amount: "Prepaid", status: "Delivered", cls: "ok" },
          { date: today, desc: `Annual ${plan.name} Payment (Hubtel)`, amount: `GHS ${plan.annualFee.toFixed(2)}`, status: "Paid", cls: "ok" }
        ]
      };

      db.users[email] = user;
      db.sessionEmail = email;
      saveDb(db);
      return { ok: true, user: buildPayload(user) };
    },

    async googleAuth(emailInput) {
      const db = loadDb();
      const email = (emailInput || "").trim().toLowerCase();
      if (!email) return { ok: false, error: "Google email is required." };

      let user = db.users[email];
      if (!user) {
        if (activeSubscriberCount(db) >= MAX_SUBSCRIBERS) {
          return { ok: false, error: `Mock limit reached (${MAX_SUBSCRIBERS} active subscribers).` };
        }
        const now = new Date().toISOString();
        const today = formatShortDate(now);
        const plan = PLANS[2];
        user = {
          name: email.split("@")[0].replace(/[._]/g, " "),
          email,
          phone: "",
          network: "MTN Ghana",
          role: "subscriber",
          deletedAt: null,
          provider: "google",
          planId: plan.id,
          cycleDay: 1,
          cyclesRemaining: 12,
          cycleStartedAt: now,
          cycleExpiresAt: addDays(now, 30),
          history: [
            { date: today, desc: `Cycle 1 Delivery (${plan.gb} GB — 30-Day Expiry)`, amount: "Prepaid", status: "Delivered", cls: "ok" },
            { date: today, desc: `Annual ${plan.name} Payment (Pending Activation)`, amount: `GHS ${plan.annualFee.toFixed(2)}`, status: "Paid", cls: "ok" }
          ]
        };
        db.users[email] = user;
      } else if (user.deletedAt) {
        return { ok: false, error: "This account was deleted." };
      }

      db.sessionEmail = email;
      saveDb(db);
      return { ok: true, user: buildPayload(user) };
    },

    async login(identifier) {
      const db = loadDb();
      const key = (identifier || "").trim().toLowerCase();
      let user = db.users[key];

      if (!user) {
        user = Object.values(db.users).find(
          (u) => u.phone && u.phone.replace(/\s+/g, "") === key.replace(/\s+/g, "")
        );
      }

      if (!user || user.deletedAt) {
        return {
          ok: false,
          error: "Account not found. Try owner@lasbit.gh, mary.asamoah@email.com, kofi.mensah@email.com, or Sign Up."
        };
      }

      db.sessionEmail = user.email;
      saveDb(db);
      return { ok: true, user: buildPayload(user) };
    },

    async updateProfile(email, updates) {
      const db = loadDb();
      const user = db.users[(email || "").toLowerCase()];
      if (!user || user.deletedAt) return { ok: false, error: "User not found." };
      if (updates.name) user.name = updates.name.trim();
      if (updates.phone !== undefined) user.phone = updates.phone.trim();
      saveDb(db);
      return { ok: true, user: buildPayload(user) };
    },

    async logout() {
      const db = loadDb();
      db.sessionEmail = null;
      saveDb(db);
      return { ok: true };
    },

    async deleteAccount(email) {
      const db = loadDb();
      const key = (email || db.sessionEmail || "").toLowerCase();
      const user = db.users[key];
      if (!user) return { ok: false, error: "Account not found." };

      // Soft-delete / anonymize so a test subscriber slot opens back up
      user.deletedAt = new Date().toISOString();
      user.name = "Deleted User";
      user.phone = "";
      user.role = "subscriber";
      if (db.sessionEmail === key) db.sessionEmail = null;
      saveDb(db);
      return { ok: true };
    },

    async getAdminProfit() {
      const db = loadDb();
      const current = db.users[db.sessionEmail];
      if (!current || current.deletedAt || current.role !== "admin") {
        return { ok: false, status: 403, error: "403 Forbidden: Owner access only." };
      }
      return {
        ok: true,
        metrics: {
          plan1: 33,
          plan2: 30,
          plan3: 60,
          activeSubscribers: activeSubscriberCount(db),
          maxSubscribers: MAX_SUBSCRIBERS
        }
      };
    },

    resetMockDb() {
      const seeded = seedDatabase();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
  };
})();
