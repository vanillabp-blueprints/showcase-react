/** The texts of the parts, per language of the cockpit. */
export type Language = 'en' | 'de';

const texts = {
  en: {
    title: 'Process driver',
    intro: 'Brings a new case of loan-maintenance to a state of its process. Nothing is mocked: the driver plays the users through the API of the module.',
    state: 'State',
    advance: 'Bring a case to this state',
    reached: 'Reached',
    caseId: 'Case',
    userTask: 'Open user task',
    noUserTask: 'nobody has a task to do in this state',
    failed: 'The state was not reached',
    off: 'The process driver is switched off. Start the application with the Maven profile test-driver and the property process-driver.enabled=true.',
  },
  de: {
    title: 'Prozesstreiber',
    intro: 'Bringt einen neuen Fall von loan-maintenance in einen Zustand seines Prozesses. Nichts ist simuliert: Der Treiber spielt die Benutzer über die API des Moduls.',
    state: 'Zustand',
    advance: 'Einen Fall in diesen Zustand bringen',
    reached: 'Erreicht',
    caseId: 'Fall',
    userTask: 'Offene Benutzeraufgabe',
    noUserTask: 'in diesem Zustand hat niemand etwas zu tun',
    failed: 'Der Zustand wurde nicht erreicht',
    off: 'Der Prozesstreiber ist ausgeschaltet. Die Anwendung mit dem Maven-Profil test-driver und der Eigenschaft process-driver.enabled=true starten.',
  },
} as const;

/**
 * The texts for a language. An unknown language gets English.
 *
 * @param language The language code the cockpit set on the part.
 */
export const textsOf = (language: string) => texts[language as Language] ?? texts.en;

const startReviewTexts = {
  en: {
    startReview: 'Start portfolio review',
    title: 'Start portfolio review',
    intro: 'A requested review takes every loan of the register which no other running review holds.',
    reason: 'Reason',
    reasonHint: 'Why do you start the review? At most 200 characters.',
    start: 'Start',
    cancel: 'Cancel',
    sending: 'Starting…',
    started: 'The portfolio review was started. Its number is',
    running: 'A requested portfolio review is still running.',
    refusedByModule: 'The portfolio review was not started. Please check the marked field.',
    failed: 'The loan service did not answer. Please try again.',
    problems: {
      MISSING: 'This field is required.',
      TOO_LONG: 'The reason has at most 200 characters.',
    },
  },
  de: {
    startReview: 'Portfolioprüfung starten',
    title: 'Portfolioprüfung starten',
    intro: 'Eine angeforderte Prüfung nimmt jeden Kredit des Registers, den keine andere laufende Prüfung hält.',
    reason: 'Grund',
    reasonHint: 'Warum starten Sie die Prüfung? Höchstens 200 Zeichen.',
    start: 'Starten',
    cancel: 'Abbrechen',
    sending: 'Wird gestartet…',
    started: 'Die Portfolioprüfung wurde gestartet. Ihre Nummer ist',
    running: 'Eine angeforderte Portfolioprüfung läuft noch.',
    refusedByModule: 'Die Portfolioprüfung wurde nicht gestartet. Bitte prüfen Sie das markierte Feld.',
    failed: 'Der Kreditservice hat nicht geantwortet. Bitte versuchen Sie es noch einmal.',
    problems: {
      MISSING: 'Dieses Feld ist erforderlich.',
      TOO_LONG: 'Der Grund hat höchstens 200 Zeichen.',
    },
  },
} as const;

export type StartReviewTexts = (typeof startReviewTexts)['en'];

/**
 * The texts of the button and the dialog "Start portfolio review" for a language. An unknown
 * language gets English.
 *
 * @param language The language code the cockpit set on the part.
 */
export const startReviewTextsOf = (language: string | undefined): StartReviewTexts =>
  (startReviewTexts[language as Language] ?? startReviewTexts.en) as StartReviewTexts;

const assessLoanAtRiskTexts = {
  en: {
    loading: 'Loading…',
    caseData: 'The loan',
    portfolioReview: 'Portfolio review',
    loanAccount: 'Loan account',
    customer: 'Customer',
    amount: 'Amount',
    payoutDate: 'Paid out on',
    oldScore: 'Last known score',
    newScore: 'New score',
    watchList: 'On the watch list',
    yes: 'Yes',
    no: 'No',
    history: 'Earlier reviews of this loan',
    noHistory: 'This loan was not reviewed before.',
    reviewedAt: 'Reviewed on',
    review: 'Review',
    scores: 'Score',
    earlierDecision: 'Decision',
    decidedBy: 'Decided by',
    noDecision: 'no decision needed',
    decision: 'Decision',
    noAction: 'No action',
    putOnWatchList: 'Put on watch list',
    takeOffWatchList: 'Take off watch list',
    decisions: {
      NO_ACTION: 'No action',
      PUT_ON_WATCH_LIST: 'Put on watch list',
      TAKE_OFF_WATCH_LIST: 'Take off watch list',
    } as Record<string, string>,
    comment: 'Comment',
    commentHint: 'Required unless there is no action, at most 1,000 characters',
    save: 'Save',
    complete: 'Complete',
    saved: 'The draft is saved.',
    completedNotification: 'The decision about the loan is recorded.',
    completed: 'This task is completed.',
    problems: {
      decision: 'Choose a decision.',
      notOnWatchList: 'This loan is not on the watch list.',
      comment: 'A comment is required unless there is no action.',
      tooLong: 'The comment is too long.',
    },
    notAllowed: 'Only the risk team works on this task.',
    notOpen: 'This task is not open any more.',
    failed: 'The loan service did not answer. Please try again.',
  },
  de: {
    loading: 'Wird geladen…',
    caseData: 'Der Kredit',
    portfolioReview: 'Portfolioprüfung',
    loanAccount: 'Kreditkonto',
    customer: 'Kunde',
    amount: 'Betrag',
    payoutDate: 'Ausgezahlt am',
    oldScore: 'Zuletzt bekannter Score',
    newScore: 'Neuer Score',
    watchList: 'Auf der Beobachtungsliste',
    yes: 'Ja',
    no: 'Nein',
    history: 'Frühere Prüfungen dieses Kredits',
    noHistory: 'Dieser Kredit wurde noch nie geprüft.',
    reviewedAt: 'Geprüft am',
    review: 'Prüfung',
    scores: 'Score',
    earlierDecision: 'Entscheidung',
    decidedBy: 'Entschieden von',
    noDecision: 'keine Entscheidung nötig',
    decision: 'Entscheidung',
    noAction: 'Keine Maßnahme',
    putOnWatchList: 'Auf die Beobachtungsliste setzen',
    takeOffWatchList: 'Von der Beobachtungsliste nehmen',
    decisions: {
      NO_ACTION: 'Keine Maßnahme',
      PUT_ON_WATCH_LIST: 'Auf die Beobachtungsliste setzen',
      TAKE_OFF_WATCH_LIST: 'Von der Beobachtungsliste nehmen',
    } as Record<string, string>,
    comment: 'Kommentar',
    commentHint: 'Erforderlich, außer bei keiner Maßnahme, höchstens 1.000 Zeichen',
    save: 'Speichern',
    complete: 'Abschließen',
    saved: 'Der Entwurf ist gespeichert.',
    completedNotification: 'Die Entscheidung zum Kredit ist erfasst.',
    completed: 'Diese Aufgabe ist abgeschlossen.',
    problems: {
      decision: 'Bitte wählen Sie eine Entscheidung.',
      notOnWatchList: 'Dieser Kredit ist nicht auf der Beobachtungsliste.',
      comment: 'Ein Kommentar ist erforderlich, außer bei keiner Maßnahme.',
      tooLong: 'Der Kommentar ist zu lang.',
    },
    notAllowed: 'Nur das Risikoteam bearbeitet diese Aufgabe.',
    notOpen: 'Diese Aufgabe ist nicht mehr offen.',
    failed: 'Der Kreditservice hat nicht geantwortet. Bitte versuchen Sie es noch einmal.',
  },
} as const;

export type AssessLoanAtRiskTexts = (typeof assessLoanAtRiskTexts)['en'];

/**
 * The texts of the form "Assess loan at risk" for a language. An unknown language gets English.
 *
 * @param language The language code the cockpit set on the part.
 */
export const assessLoanAtRiskTextsOf = (language: string | undefined): AssessLoanAtRiskTexts =>
  (assessLoanAtRiskTexts[language as Language] ?? assessLoanAtRiskTexts.en) as AssessLoanAtRiskTexts;

const portfolioReviewTexts = {
  en: {
    loading: 'Loading…',
    details: 'Portfolio review',
    reviewNumber: 'Number',
    kind: 'Kind',
    requestedBy: 'Requested by',
    reason: 'Reason',
    startedAt: 'Started at',
    status: 'Status',
    finalStatus: 'Final status',
    endedAt: 'Ended at',
    system: 'the system',
    loans: 'Loans of the review',
    noLoans: 'The review took no loan.',
    loanAccountNumber: 'Loan account',
    customer: 'Customer',
    oldScore: 'Old score',
    newScore: 'New score',
    atRisk: 'At risk',
    decision: 'Decision',
    decidedBy: 'Decided by',
    yes: 'yes',
    no: 'no',
    none: '–',
    decisions: {
      NO_ACTION: 'No action',
      PUT_ON_WATCH_LIST: 'Put on watch list',
      TAKE_OFF_WATCH_LIST: 'Take off watch list',
    } as Record<string, string>,
    noActions: 'There is nothing you can do on this case.',
    notAllowed: 'Only the risk managers and the risk team see portfolio reviews.',
    notFound: 'There is no such portfolio review.',
    failed: 'The loan service did not answer. Please try again.',
  },
  de: {
    loading: 'Wird geladen…',
    details: 'Portfolioprüfung',
    reviewNumber: 'Nummer',
    kind: 'Art',
    requestedBy: 'Angefordert von',
    reason: 'Grund',
    startedAt: 'Gestartet am',
    status: 'Status',
    finalStatus: 'Endstatus',
    endedAt: 'Beendet am',
    system: 'das System',
    loans: 'Kredite der Prüfung',
    noLoans: 'Die Prüfung hat keinen Kredit genommen.',
    loanAccountNumber: 'Kreditkonto',
    customer: 'Kunde',
    oldScore: 'Alter Score',
    newScore: 'Neuer Score',
    atRisk: 'Gefährdet',
    decision: 'Entscheidung',
    decidedBy: 'Entschieden von',
    yes: 'ja',
    no: 'nein',
    none: '–',
    decisions: {
      NO_ACTION: 'Keine Maßnahme',
      PUT_ON_WATCH_LIST: 'Auf die Beobachtungsliste setzen',
      TAKE_OFF_WATCH_LIST: 'Von der Beobachtungsliste nehmen',
    } as Record<string, string>,
    noActions: 'Hier gibt es nichts zu tun.',
    notAllowed: 'Nur die Risikomanager und das Risikoteam sehen Portfolioprüfungen.',
    notFound: 'Diese Portfolioprüfung gibt es nicht.',
    failed: 'Der Kreditservice hat nicht geantwortet. Bitte versuchen Sie es noch einmal.',
  },
};

export type PortfolioReviewTexts = (typeof portfolioReviewTexts)['en'];

/**
 * The texts of the case page of a portfolio review for a language. An unknown language gets English.
 *
 * @param language The language code the cockpit set on the part.
 */
export const portfolioReviewTextsOf = (language: string | undefined): PortfolioReviewTexts =>
  (portfolioReviewTexts[language as Language] ?? portfolioReviewTexts.en) as PortfolioReviewTexts;

/** Every group of texts, so that a test can compare the languages. */
export const allTexts = { texts, startReviewTexts, assessLoanAtRiskTexts, portfolioReviewTexts };
