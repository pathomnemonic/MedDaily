/**
 * Shell interface strings, extracted character-for-character from the components
 * that rendered them as literals before this package. This is the single home
 * for shell copy and the unblock for future translation.
 *
 * Games.tsx internal game strings and src/data*.ts content banks are NOT extracted
 * in this pass. They follow in a later package.
 *
 * Every value here is exactly the string the component showed before extraction.
 * No wording change of any kind was made. Prices and trial terms are composed at
 * runtime from store data via planLine / perMonthLine; they are not duplicated here.
 */

export const S = {
  // --- Splash (Splash.tsx) ---
  splash: {
    titleScreen: "Roundsy title screen",
    logo: "roundsy",
    tag: "THE MEDICAL MINI-GAME ARCADE",
    start: "TAP TO START",
    hint: "\u{1F50A} sound & music on \u00B7 mute any time in the top bar",
  },

  // --- Onboarding (Onboarding.tsx) ---
  onboarding: {
    dialog: "Welcome to Roundsy",
    back: "Back",
    next: "Next",
    getStarted: "Get started",
    skip: "Skip",
  },

  // --- Review screen (ReviewScreen.tsx) ---
  review: {
    eyebrow: "REVIEW",
    emptyTitle: "Nothing to review yet.",
    emptyBody: "When you miss a question in DoctorDle or Trivia Rumble, it lands here for spaced review. Keep playing and missed questions will appear automatically.",
    caughtUpTitle: "All caught up!",
    limitTitle: "Daily limit reached.",
    sessionTitle: "Session complete!",
    spacedReview: "Spaced review",
    diagnosisEyebrow: "DIAGNOSIS REVIEW",
    triviaEyebrow: "TRIVIA REVIEW",
    correct: "\u2713 Correct!",
    nextButton: "Next \u25B6",
    proEyebrow: "ROUNDSY PRO",
    proTitle: "Unlimited reviews with Pro",
    proBody: "Free players get 5 reviews a day. Pro removes the limit so you can review everything that is due.",
    seeProButton: "See Roundsy Pro",
  },

  // --- Paywall (Paywall.tsx) ---
  paywall: {
    eyebrow: "ROUNDSY PRO",
    title: "More rounds. Safer streaks.",
    subtitle: "The daily round is free forever, and it always will be. Pro adds new things on top, and takes nothing away.",
    archiveTitle: "The full archive",
    archiveBody: "Play any past daily round since launch, any time. Archive plays count toward your history, best scores and trophies, and never touch your streak.",
    freezeTitle: "Streak freezes",
    freezeBody: "Two freezes a month, spent automatically only when one would save your streak. Miss a day or two and the streak survives.",
    yourPlan: "YOUR PLAN",
    manageSubscription: "Manage subscription",
    restorePurchases: "Restore purchases",
    freeAccountNeeded: "FREE ACCOUNT NEEDED",
    proLivesOnAccount: "Pro lives on your account",
    proLivesOnAccountBody: "So a purchase follows you across devices, Pro needs the free Roundsy account. Sign in from Options, then come back here.",
    signInFromOptions: "Sign in from Options",
    tryItFirst: "TRY IT FIRST",
    trialTitle: "7 days of Pro, free",
    trialBody: "No card. Nothing to cancel. The trial simply ends after 7 days unless you subscribe.",
    startTrial: "Start your 7 day free trial",
    pickAPlan: "PICK A PLAN",
    subscribe: "Subscribe",
    yearlyBlurb: "The whole year, one payment",
    monthlyBlurb: "Renew or cancel any month",
    opening: "Opening\u2026",
    starting: "Starting\u2026",
    restoring: "Restoring\u2026",
    fine: "Subscriptions renew automatically until cancelled, and can be cancelled any time in your store account settings. The free trial is once per account and needs no card. Prices are in US dollars; your store may show a local price. By subscribing you agree to the ",
    termsLink: "terms of service",
    andThe: " and the ",
    privacyLink: "privacy policy",
    finePeriod: ".",
  },

  // --- AccountCard (AccountCard.tsx) ---
  account: {
    sectionLabel: "Account",
    title: "Account",
    optional: "optional",
    signedOutBody: "Play with no account at all. Sign in only if you want your progress backed up and available on another device.",
    continueGoogle: "Continue with Google",
    openingGoogle: "Opening Google\u2026",
    signInApple: "Sign in with Apple",
    openingApple: "Opening Apple\u2026",
    orUseEmail: "or use email",
    signIn: "Sign in",
    signingIn: "Signing in\u2026",
    createAccount: "Create account",
    creating: "Creating\u2026",
    useEmailCode: "Use an email code instead",
    emailMeCode: "Email me a code",
    sending: "Sending\u2026",
    usePassword: "Use a password instead",
    checking: "Checking\u2026",
    useDifferentEmail: "Use a different email",
    termsPrefix: "By continuing you agree to the ",
    termsLink: "terms of service",
    andThe: " and the ",
    privacyLink: "privacy policy",
    termsSuffix: ". A Roundsy account is separate from any other app\u2019s, even with the same email.",
    saveName: "Save name",
    backUpAuto: "Back up automatically",
    backUpAutoSub: "Sends results and progress to your Roundsy account after each round.",
    backUpNow: "Back up now",
    syncing: "Syncing\u2026",
    signOut: "Sign out",
    notBackedUp: "Not backed up yet.",
    deleteTitle: "Delete Roundsy account",
    deleteBody: "Removes your Roundsy profile, cloud progress and room history. Progress on this device stays until you erase it. Your sign-in itself is not removed here.",
    deletePrompt: "Delete my Roundsy account\u2026",
    deleteForever: "Delete forever",
    deleting: "Deleting\u2026",
    cancel: "Cancel",
  },

  // --- ProCard (ProCard.tsx) ---
  pro: {
    sectionLabel: "Roundsy Pro",
    title: "Roundsy Pro",
    active: "active",
    optionalTag: "optional",
    activeBody: "Pro is on for this account: the full archive is open and streak freezes are standing by.",
    manageSubscription: "Manage subscription",
    opening: "Opening\u2026",
    proDetails: "Pro details",
    inactiveBody: "Play past rounds in the archive and keep your streak safe with two freezes a month. The daily round stays free forever.",
    startTrial: "Start 7 day free trial",
    starting: "Starting\u2026",
    seeProButton: "See Roundsy Pro",
    restorePurchases: "Restore purchases",
    restoring: "Restoring\u2026",
  },

  // --- ReminderCard (ReminderCard.tsx) ---
  reminder: {
    sectionLabel: "Daily reminder",
    title: "Daily reminder",
    body: "One notification a day at the time you choose, and it skips days you have already played. It mentions your streak when you have one to protect. It stays on your phone.",
    toggleLabel: "Remind me daily",
    toggleSub: "Turn it off any time.",
    timeLabel: "Time",
    riskTitle: "Streak risk alert",
    riskBody: "A separate evening notification when you haven\u2019t finished the daily round yet. If you have a Pro streak freeze available it will let you know.",
    riskToggle: "Evening streak alert",
    riskToggleSub: "Fires only when you have a streak to protect and haven\u2019t finished the round.",
    riskTimeLabel: "Alert time",
    permissionOff: "Notifications are turned off for Roundsy in your phone\u2019s settings.",
    error: "Couldn\u2019t change the reminder. Try again.",
  },

  // --- App.tsx completion overlay ---
  completion: {
    roundComplete: "Round complete",
    shareResult: "Share result \u2197",
    breathe: "\u2661 Take a breath between rounds.",
    practiceNote: "Practice runs are not recorded",
    roomPrefix: "Your result is shared with this room",
    perfect: "PERFECT",
    great: "GREAT",
    tryAgain: "TRY AGAIN",
    complete: "COMPLETE",
    roundCompleteLabel: "ROUND COMPLETE",
  },
} as const;
