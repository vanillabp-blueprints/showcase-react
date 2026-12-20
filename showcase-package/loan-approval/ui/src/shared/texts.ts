/** The texts of the parts, per language of the cockpit. */
export type Language = 'en' | 'de';

const texts = {
  en: {
    title: 'Process driver',
    intro: 'Brings a new case of loan-approval to a state of its process. Nothing is mocked: the driver plays the users through the API of the module.',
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
    intro: 'Bringt einen neuen Fall von loan-approval in einen Zustand seines Prozesses. Nichts ist simuliert: Der Treiber spielt die Benutzer über die API des Moduls.',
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

const startFormTexts = {
  en: {
    requestLoan: 'Request a loan',
    title: 'Request a loan',
    customerNumber: 'Customer number',
    customerNumberHint: 'C- and 6 digits, for example C-100001',
    amount: 'Amount in EUR',
    amountHint: '1,000.00 to 250,000.00',
    termMonths: 'Term in months',
    termMonthsHint: '12 to 120',
    purpose: 'Purpose',
    purposeHint: 'At most 200 characters',
    documents: 'Documents handed in',
    documentType: 'Document type',
    archiveReference: 'Reference in the document archive',
    addDocument: 'Add a document',
    removeDocument: 'Remove',
    request: 'Request',
    cancel: 'Cancel',
    sending: 'Sending…',
    created: 'The loan request was created. Its number is',
    refusedByModule: 'The loan request was not accepted. Please check the marked fields.',
    failed: 'The loan service did not answer. Please try again.',
    documentTypes: {
      IDENTITY_DOCUMENT: 'Identity document',
      PROOF_OF_INCOME: 'Proof of income',
      BANK_STATEMENTS: 'Bank statements',
      COLLATERAL_DOCUMENT: 'Collateral document',
    },
    problems: {
      MISSING: 'This field is required.',
      WRONG_FORMAT: 'The customer number is C- and 6 digits.',
      UNKNOWN: 'There is no customer with this number.',
      OUT_OF_RANGE: 'The value is out of range.',
      TOO_LONG: 'The text is too long.',
      INCOMPLETE: 'Every row needs a document type and a reference.',
      AT_LEAST_ONE: 'Add at least one document.',
    },
    amountRange: 'The amount is between 1,000.00 and 250,000.00 EUR.',
    termRange: 'The term is between 12 and 120 months.',
  },
  de: {
    requestLoan: 'Kredit beantragen',
    title: 'Kredit beantragen',
    customerNumber: 'Kundennummer',
    customerNumberHint: 'C- und 6 Ziffern, zum Beispiel C-100001',
    amount: 'Betrag in EUR',
    amountHint: '1.000,00 bis 250.000,00',
    termMonths: 'Laufzeit in Monaten',
    termMonthsHint: '12 bis 120',
    purpose: 'Verwendungszweck',
    purposeHint: 'Höchstens 200 Zeichen',
    documents: 'Abgegebene Unterlagen',
    documentType: 'Art der Unterlage',
    archiveReference: 'Nummer im Dokumentenarchiv',
    addDocument: 'Unterlage hinzufügen',
    removeDocument: 'Entfernen',
    request: 'Beantragen',
    cancel: 'Abbrechen',
    sending: 'Wird gesendet…',
    created: 'Der Kreditantrag wurde angelegt. Seine Nummer ist',
    refusedByModule: 'Der Kreditantrag wurde nicht angenommen. Bitte prüfen Sie die markierten Felder.',
    failed: 'Der Kreditservice hat nicht geantwortet. Bitte versuchen Sie es noch einmal.',
    documentTypes: {
      IDENTITY_DOCUMENT: 'Ausweis',
      PROOF_OF_INCOME: 'Einkommensnachweis',
      BANK_STATEMENTS: 'Kontoauszüge',
      COLLATERAL_DOCUMENT: 'Sicherheitenunterlage',
    },
    problems: {
      MISSING: 'Dieses Feld ist erforderlich.',
      WRONG_FORMAT: 'Die Kundennummer besteht aus C- und 6 Ziffern.',
      UNKNOWN: 'Es gibt keinen Kunden mit dieser Nummer.',
      OUT_OF_RANGE: 'Der Wert liegt außerhalb des erlaubten Bereichs.',
      TOO_LONG: 'Der Text ist zu lang.',
      INCOMPLETE: 'Jede Zeile braucht eine Art der Unterlage und eine Nummer.',
      AT_LEAST_ONE: 'Fügen Sie mindestens eine Unterlage hinzu.',
    },
    amountRange: 'Der Betrag liegt zwischen 1.000,00 und 250.000,00 EUR.',
    termRange: 'Die Laufzeit liegt zwischen 12 und 120 Monaten.',
  },
} as const;

export type StartFormTexts = (typeof startFormTexts)['en'];

/**
 * The texts of the button and the start form for a language. An unknown language gets English.
 *
 * @param language The language code the cockpit set on the part.
 */
export const startFormTextsOf = (language: string | undefined): StartFormTexts =>
  (startFormTexts[language as Language] ?? startFormTexts.en) as StartFormTexts;

const overdraftFormTexts = {
  en: {
    requestOverdraft: 'Request an overdraft',
    title: 'Request an overdraft',
    customerNumber: 'Customer number',
    customerNumberHint: 'C- and 6 digits, for example C-100002',
    currentAccount: 'Current account',
    currentAccountHint: 'One of the current accounts of the customer. The form offers them once the customer is found.',
    requestedLimit: 'Requested limit in EUR',
    requestedLimitHint: '500 to 10,000, in steps of 100',
    request: 'Request',
    cancel: 'Cancel',
    sending: 'Sending…',
    created: 'The overdraft request was created. Its number is',
    refusedByModule: 'The overdraft request was not accepted. Please check the marked fields.',
    failed: 'The loan service did not answer. Please try again.',
    problems: {
      MISSING: 'This field is required.',
      WRONG_FORMAT: 'The customer number is C- and 6 digits.',
      UNKNOWN: 'There is no customer with this number.',
      NOT_OF_THE_CUSTOMER: 'This is not a current account of the customer.',
      OUT_OF_RANGE: 'The value is out of range.',
      NOT_IN_STEPS: 'The limit goes in steps of 100 EUR.',
    },
    limitRange: 'The limit is between 500 and 10,000 EUR.',
    limitSteps: 'The limit goes in steps of 100 EUR.',
  },
  de: {
    requestOverdraft: 'Überziehungsrahmen beantragen',
    title: 'Überziehungsrahmen beantragen',
    customerNumber: 'Kundennummer',
    customerNumberHint: 'C- und 6 Ziffern, zum Beispiel C-100002',
    currentAccount: 'Girokonto',
    currentAccountHint: 'Eines der Girokonten des Kunden. Das Formular bietet sie an, sobald der Kunde gefunden ist.',
    requestedLimit: 'Gewünschter Rahmen in EUR',
    requestedLimitHint: '500 bis 10.000, in Schritten von 100',
    request: 'Beantragen',
    cancel: 'Abbrechen',
    sending: 'Wird gesendet…',
    created: 'Der Überziehungsrahmen wurde beantragt. Seine Nummer ist',
    refusedByModule: 'Der Überziehungsrahmen wurde nicht angenommen. Bitte prüfen Sie die markierten Felder.',
    failed: 'Der Kreditservice hat nicht geantwortet. Bitte versuchen Sie es noch einmal.',
    problems: {
      MISSING: 'Dieses Feld ist erforderlich.',
      WRONG_FORMAT: 'Die Kundennummer besteht aus C- und 6 Ziffern.',
      UNKNOWN: 'Es gibt keinen Kunden mit dieser Nummer.',
      NOT_OF_THE_CUSTOMER: 'Das ist kein Girokonto des Kunden.',
      OUT_OF_RANGE: 'Der Wert liegt außerhalb des erlaubten Bereichs.',
      NOT_IN_STEPS: 'Der Rahmen geht in Schritten von 100 EUR.',
    },
    limitRange: 'Der Rahmen liegt zwischen 500 und 10.000 EUR.',
    limitSteps: 'Der Rahmen geht in Schritten von 100 EUR.',
  },
} as const;

export type OverdraftFormTexts = (typeof overdraftFormTexts)['en'];

/**
 * The texts of the button and the form "Request an overdraft" for a language. An unknown language
 * gets English.
 *
 * @param language The language code the cockpit set on the part.
 */
export const overdraftFormTextsOf = (language: string | undefined): OverdraftFormTexts =>
  (overdraftFormTexts[language as Language] ?? overdraftFormTexts.en) as OverdraftFormTexts;

const withdrawTexts = {
  en: {
    hint: 'The customer withdraws the loan request. Whatever the case is doing ends at once, and the customer gets a letter. This cannot be undone.',
    reason: 'Reason',
    cancel: 'Cancel',
    submit: 'Withdraw',
    notification: 'The loan request is withdrawn.',
    problems: {
      MISSING: 'Enter the reason of the withdrawal.',
      TOO_LONG: 'The reason is too long. Keep it below 1,000 characters.',
    },
    notAllowed: 'Only advisors and team leads withdraw a loan request.',
    notFound: 'There is no such loan request.',
    tooLate: 'This loan request can no longer be withdrawn.',
    failed: 'The loan service did not answer. Please try again.',
  },
  de: {
    hint: 'Der Kunde zieht den Kreditantrag zurück. Was der Fall gerade tut, endet sofort, und der Kunde bekommt einen Brief. Das lässt sich nicht rückgängig machen.',
    reason: 'Grund',
    cancel: 'Abbrechen',
    submit: 'Zurückziehen',
    notification: 'Der Kreditantrag ist zurückgezogen.',
    problems: {
      MISSING: 'Geben Sie den Grund der Rücknahme ein.',
      TOO_LONG: 'Der Grund ist zu lang. Bleiben Sie unter 1.000 Zeichen.',
    },
    notAllowed: 'Nur Berater und Teamleiter ziehen einen Kreditantrag zurück.',
    notFound: 'Diesen Kreditantrag gibt es nicht.',
    tooLate: 'Dieser Kreditantrag kann nicht mehr zurückgezogen werden.',
    failed: 'Der Kreditservice hat nicht geantwortet. Bitte versuchen Sie es noch einmal.',
  },
};

export type WithdrawTexts = (typeof withdrawTexts)['en'];

/**
 * The texts of the reason form of a withdrawal for a language. An unknown language gets English.
 *
 * @param language The language code the cockpit set on the part.
 */
export const withdrawTextsOf = (language: string | undefined): WithdrawTexts =>
  (withdrawTexts[language as Language] ?? withdrawTexts.en) as WithdrawTexts;

const callCustomerTexts = {
  en: {
    loading: 'Loading…',
    caseData: 'The loan request',
    loanRequest: 'Loan request',
    customer: 'Customer',
    phone: 'Phone',
    preferredLanguage: 'Preferred language',
    amount: 'Amount',
    term: 'Term',
    months: 'months',
    purpose: 'Purpose',
    promisedAnswerDate: 'Answer promised by',
    attempts: 'Earlier attempts',
    languages: { en: 'English', de: 'German' } as Record<string, string>,
    consent: 'Customer agrees to the credit check',
    save: 'Save',
    confirmed: 'Customer confirmed',
    notReached: 'Not reached',
    withdraws: 'Customer withdraws',
    withdrawnDone: 'The loan request is withdrawn. This task is closed.',
    followUpDate: 'Comes back on',
    notReachedDone: 'Noted. The task comes back in your list on the follow-up date.',
    saved: 'The draft is saved.',
    completedNotification: 'The call is recorded. The loan request goes on.',
    completed: 'This task is completed.',
    consentMissing: 'The credit check needs the consent of the customer.',
    notAllowed: 'Only advisors work on this task.',
    notOpen: 'This task is not open any more.',
    failed: 'The loan service did not answer. Please try again.',
  },
  de: {
    loading: 'Wird geladen…',
    caseData: 'Der Kreditantrag',
    loanRequest: 'Kreditantrag',
    customer: 'Kunde',
    phone: 'Telefon',
    preferredLanguage: 'Bevorzugte Sprache',
    amount: 'Betrag',
    term: 'Laufzeit',
    months: 'Monate',
    purpose: 'Verwendungszweck',
    promisedAnswerDate: 'Antwort zugesagt bis',
    attempts: 'Frühere Versuche',
    languages: { en: 'Englisch', de: 'Deutsch' } as Record<string, string>,
    consent: 'Der Kunde stimmt der Bonitätsprüfung zu',
    save: 'Speichern',
    confirmed: 'Kunde hat bestätigt',
    notReached: 'Nicht erreicht',
    withdraws: 'Kunde zieht zurück',
    withdrawnDone: 'Der Kreditantrag ist zurückgezogen. Diese Aufgabe ist geschlossen.',
    followUpDate: 'Kommt wieder am',
    notReachedDone: 'Vermerkt. Die Aufgabe kommt am Wiedervorlagetermin zurück in Ihre Liste.',
    saved: 'Der Entwurf ist gespeichert.',
    completedNotification: 'Der Anruf ist festgehalten. Der Kreditantrag geht weiter.',
    completed: 'Diese Aufgabe ist erledigt.',
    consentMissing: 'Die Bonitätsprüfung braucht die Zustimmung des Kunden.',
    notAllowed: 'Nur Berater bearbeiten diese Aufgabe.',
    notOpen: 'Diese Aufgabe ist nicht mehr offen.',
    failed: 'Der Kreditservice hat nicht geantwortet. Bitte versuchen Sie es noch einmal.',
  },
};

export type CallCustomerTexts = (typeof callCustomerTexts)['en'];

/**
 * The texts of the form "Call customer" for a language. An unknown language gets English.
 *
 * @param language The language code the cockpit set on the part.
 */
export const callCustomerTextsOf = (language: string | undefined): CallCustomerTexts =>
  (callCustomerTexts[language as Language] ?? callCustomerTexts.en) as CallCustomerTexts;

const checkDocumentTexts = {
  en: {
    loading: 'Loading…',
    caseData: 'The document',
    loanRequest: 'Loan request',
    customer: 'Customer',
    documentType: 'Document type',
    archiveReference: 'Reference in the document archive',
    amount: 'Amount',
    decision: 'Decision',
    accept: 'Accept',
    reject: 'Reject',
    reason: 'Reason',
    reasonChoose: 'Choose a reason',
    note: 'Note',
    noteHint: 'At most 500 characters',
    noteRequiredForOther: 'The reason "Other" needs a note.',
    save: 'Save',
    complete: 'Complete',
    saved: 'The draft is saved.',
    completedNotification: 'The check is recorded.',
    completed: 'This task is completed.',
    documentTypes: {
      IDENTITY_DOCUMENT: 'Identity document',
      PROOF_OF_INCOME: 'Proof of income',
      BANK_STATEMENTS: 'Bank statements',
      COLLATERAL_DOCUMENT: 'Collateral document',
    } as Record<string, string>,
    reasons: {
      UNREADABLE: 'Unreadable',
      EXPIRED: 'Expired',
      WRONG_PERSON: 'Wrong person',
      INCOMPLETE: 'Incomplete',
      OTHER: 'Other',
    } as Record<string, string>,
    problems: {
      decision: 'Choose accept or reject.',
      reason: 'A rejection needs a reason.',
      note: 'The reason "Other" needs a note.',
      tooLong: 'The note is too long.',
    },
    notAllowed: 'Only the back office works on this task.',
    notOpen: 'This task is not open any more.',
    failed: 'The loan service did not answer. Please try again.',
  },
  de: {
    loading: 'Wird geladen…',
    caseData: 'Die Unterlage',
    loanRequest: 'Kreditantrag',
    customer: 'Kunde',
    documentType: 'Art der Unterlage',
    archiveReference: 'Nummer im Dokumentenarchiv',
    amount: 'Betrag',
    decision: 'Entscheidung',
    accept: 'Annehmen',
    reject: 'Ablehnen',
    reason: 'Grund',
    reasonChoose: 'Grund wählen',
    note: 'Notiz',
    noteHint: 'Höchstens 500 Zeichen',
    noteRequiredForOther: 'Der Grund "Sonstiges" braucht eine Notiz.',
    save: 'Speichern',
    complete: 'Abschließen',
    saved: 'Der Entwurf ist gespeichert.',
    completedNotification: 'Die Prüfung ist festgehalten.',
    completed: 'Diese Aufgabe ist erledigt.',
    documentTypes: {
      IDENTITY_DOCUMENT: 'Ausweis',
      PROOF_OF_INCOME: 'Einkommensnachweis',
      BANK_STATEMENTS: 'Kontoauszüge',
      COLLATERAL_DOCUMENT: 'Sicherheitenunterlage',
    } as Record<string, string>,
    reasons: {
      UNREADABLE: 'Unleserlich',
      EXPIRED: 'Abgelaufen',
      WRONG_PERSON: 'Falsche Person',
      INCOMPLETE: 'Unvollständig',
      OTHER: 'Sonstiges',
    } as Record<string, string>,
    problems: {
      decision: 'Wählen Sie Annehmen oder Ablehnen.',
      reason: 'Eine Ablehnung braucht einen Grund.',
      note: 'Der Grund "Sonstiges" braucht eine Notiz.',
      tooLong: 'Die Notiz ist zu lang.',
    },
    notAllowed: 'Nur die Backoffice-Mitarbeiter bearbeiten diese Aufgabe.',
    notOpen: 'Diese Aufgabe ist nicht mehr offen.',
    failed: 'Der Kreditservice hat nicht geantwortet. Bitte versuchen Sie es noch einmal.',
  },
};

export type CheckDocumentTexts = (typeof checkDocumentTexts)['en'];

/**
 * The texts of the form "Check document" for a language. An unknown language gets English.
 *
 * @param language The language code the cockpit set on the part.
 */
export const checkDocumentTextsOf = (language: string | undefined): CheckDocumentTexts =>
  (checkDocumentTexts[language as Language] ?? checkDocumentTexts.en) as CheckDocumentTexts;

const checkContractTexts = {
  en: {
    loading: 'Loading…',
    caseData: 'The contract',
    loanRequest: 'Loan request',
    customer: 'Customer',
    amount: 'Amount',
    term: 'Term',
    months: 'months',
    interestRate: 'Interest rate',
    monthlyInstalment: 'Monthly instalment',
    partnerBank: 'Partner bank',
    noPartnerBank: 'none',
    signingDate: 'Signed on',
    checks: 'Checks',
    signatureMatches: 'Signature matches the identity document',
    allPagesSigned: 'All pages are signed',
    save: 'Save',
    complete: 'Complete',
    saved: 'The draft is saved.',
    completedNotification: 'The check is recorded. The copies are sent.',
    completed: 'This task is completed.',
    problems: {
      signatureMatches: 'The signature must match the identity document.',
      allPagesSigned: 'All pages must be signed.',
    },
    notAllowed: 'Only the back office works on this task.',
    notOpen: 'This task is not open any more.',
    failed: 'The loan service did not answer. Please try again.',
  },
  de: {
    loading: 'Wird geladen…',
    caseData: 'Der Vertrag',
    loanRequest: 'Kreditantrag',
    customer: 'Kunde',
    amount: 'Betrag',
    term: 'Laufzeit',
    months: 'Monate',
    interestRate: 'Zinssatz',
    monthlyInstalment: 'Monatliche Rate',
    partnerBank: 'Partnerbank',
    noPartnerBank: 'keine',
    signingDate: 'Unterschrieben am',
    checks: 'Prüfungen',
    signatureMatches: 'Unterschrift stimmt mit dem Ausweis überein',
    allPagesSigned: 'Alle Seiten sind unterschrieben',
    save: 'Speichern',
    complete: 'Abschließen',
    saved: 'Der Entwurf ist gespeichert.',
    completedNotification: 'Die Prüfung ist festgehalten. Die Kopien werden versendet.',
    completed: 'Diese Aufgabe ist erledigt.',
    problems: {
      signatureMatches: 'Die Unterschrift muss mit dem Ausweis übereinstimmen.',
      allPagesSigned: 'Alle Seiten müssen unterschrieben sein.',
    },
    notAllowed: 'Nur die Backoffice-Mitarbeiter bearbeiten diese Aufgabe.',
    notOpen: 'Diese Aufgabe ist nicht mehr offen.',
    failed: 'Der Kreditservice hat nicht geantwortet. Bitte versuchen Sie es noch einmal.',
  },
};

export type CheckContractTexts = (typeof checkContractTexts)['en'];

/**
 * The texts of the form "Check contract" for a language. An unknown language gets English.
 *
 * @param language The language code the cockpit set on the part.
 */
export const checkContractTextsOf = (language: string | undefined): CheckContractTexts =>
  (checkContractTexts[language as Language] ?? checkContractTexts.en) as CheckContractTexts;

const rateManuallyTexts = {
  en: {
    loading: 'Loading…',
    caseData: 'The credit check',
    creditCheck: 'Credit check',
    customer: 'Customer',
    askedBy: 'Asked by',
    askedByKinds: {
      LOAN_REQUEST: 'Loan request',
      OVERDRAFT_REQUEST: 'Overdraft request',
      PORTFOLIO_REVIEW: 'Portfolio review',
    } as Record<string, string>,
    askingCase: 'Case',
    agencyAskedAt: 'The agency was asked on',
    rating: 'Rating',
    score: 'Score (0 to 1000)',
    source: 'Source',
    sourceHint: 'For example "second agency, report of 19 Nov"',
    save: 'Save',
    complete: 'Complete',
    saved: 'The draft is saved.',
    completedNotification: 'The score is recorded and goes to the case which asked.',
    completed: 'This task is completed.',
    problems: {
      score: {
        MISSING: 'Enter the score.',
        OUT_OF_RANGE: 'The score is a whole number from 0 to 1000.',
      } as Record<string, string>,
      source: {
        MISSING: 'Say where the score comes from.',
      } as Record<string, string>,
    },
    notAllowed: 'Only the risk team works on this task.',
    notOpen: 'This task is not open any more.',
    failed: 'The loan service did not answer. Please try again.',
  },
  de: {
    loading: 'Wird geladen…',
    caseData: 'Die Bonitätsprüfung',
    creditCheck: 'Bonitätsprüfung',
    customer: 'Kunde',
    askedBy: 'Angefragt von',
    askedByKinds: {
      LOAN_REQUEST: 'Kreditantrag',
      OVERDRAFT_REQUEST: 'Überziehungsrahmen',
      PORTFOLIO_REVIEW: 'Portfolioprüfung',
    } as Record<string, string>,
    askingCase: 'Fall',
    agencyAskedAt: 'Die Auskunftei wurde gefragt am',
    rating: 'Bewertung',
    score: 'Score (0 bis 1000)',
    source: 'Quelle',
    sourceHint: 'Zum Beispiel „zweite Auskunftei, Bericht vom 19. Nov“',
    save: 'Speichern',
    complete: 'Abschließen',
    saved: 'Der Entwurf ist gespeichert.',
    completedNotification: 'Der Score ist festgehalten und geht an den anfragenden Fall.',
    completed: 'Diese Aufgabe ist erledigt.',
    problems: {
      score: {
        MISSING: 'Geben Sie den Score ein.',
        OUT_OF_RANGE: 'Der Score ist eine ganze Zahl von 0 bis 1000.',
      } as Record<string, string>,
      source: {
        MISSING: 'Geben Sie an, woher der Score stammt.',
      } as Record<string, string>,
    },
    notAllowed: 'Nur das Risikoteam bearbeitet diese Aufgabe.',
    notOpen: 'Diese Aufgabe ist nicht mehr offen.',
    failed: 'Der Kreditservice hat nicht geantwortet. Bitte versuchen Sie es noch einmal.',
  },
};

export type RateManuallyTexts = (typeof rateManuallyTexts)['en'];

/**
 * The texts of the form "Rate customer manually" for a language. An unknown language gets English.
 *
 * @param language The language code the cockpit set on the part.
 */
export const rateManuallyTextsOf = (language: string | undefined): RateManuallyTexts =>
  (rateManuallyTexts[language as Language] ?? rateManuallyTexts.en) as RateManuallyTexts;

const creditCheckTexts = {
  en: {
    loading: 'Loading…',
    details: 'Credit check',
    creditCheck: 'Number',
    customer: 'Customer',
    customerNumber: 'Customer number',
    askedBy: 'Asked by',
    askedByKinds: {
      LOAN_REQUEST: 'Loan request',
      OVERDRAFT_REQUEST: 'Overdraft request',
      PORTFOLIO_REVIEW: 'Portfolio review',
    } as Record<string, string>,
    askingCase: 'Case which asked',
    openAskingCase: 'Open the case which asked',
    status: 'Status',
    finalStatus: 'Final status',
    endedAt: 'Ended at',
    agencyReference: 'Agency reference',
    score: 'Score',
    scoreSource: 'Source of the score',
    scoreSources: { AGENCY: 'Agency', MANUAL: 'Manual' } as Record<string, string>,
    ratedBy: 'Rated by',
    none: 'not known yet',
    noActions: 'There is nothing you can do on this case.',
    notAllowed: 'Only the risk team and the risk managers see credit checks.',
    notFound: 'There is no such credit check.',
    failed: 'The loan service did not answer. Please try again.',
  },
  de: {
    loading: 'Wird geladen…',
    details: 'Bonitätsprüfung',
    creditCheck: 'Nummer',
    customer: 'Kunde',
    customerNumber: 'Kundennummer',
    askedBy: 'Angefragt von',
    askedByKinds: {
      LOAN_REQUEST: 'Kreditantrag',
      OVERDRAFT_REQUEST: 'Überziehungsrahmen',
      PORTFOLIO_REVIEW: 'Portfolioprüfung',
    } as Record<string, string>,
    askingCase: 'Anfragender Fall',
    openAskingCase: 'Den anfragenden Fall öffnen',
    status: 'Status',
    finalStatus: 'Endstatus',
    endedAt: 'Beendet am',
    agencyReference: 'Referenz der Auskunftei',
    score: 'Score',
    scoreSource: 'Quelle des Scores',
    scoreSources: { AGENCY: 'Auskunftei', MANUAL: 'Manuell' } as Record<string, string>,
    ratedBy: 'Bewertet von',
    none: 'noch nicht bekannt',
    noActions: 'Hier gibt es nichts zu tun.',
    notAllowed: 'Nur das Risikoteam und die Risikomanager sehen Bonitätsprüfungen.',
    notFound: 'Diese Bonitätsprüfung gibt es nicht.',
    failed: 'Der Kreditservice hat nicht geantwortet. Bitte versuchen Sie es noch einmal.',
  },
};

export type CreditCheckTexts = (typeof creditCheckTexts)['en'];

/**
 * The texts of the case page of a credit check for a language. An unknown language gets English.
 *
 * @param language The language code the cockpit set on the part.
 */
export const creditCheckTextsOf = (language: string | undefined): CreditCheckTexts =>
  (creditCheckTexts[language as Language] ?? creditCheckTexts.en) as CreditCheckTexts;

const overdraftTexts = {
  en: {
    loading: 'Loading…',
    details: 'Overdraft request',
    overdraftRequest: 'Number',
    customer: 'Customer',
    customerNumber: 'Customer number',
    currentAccount: 'Current account',
    requestedLimit: 'Requested limit',
    creditScore: 'Score',
    grantedLimit: 'Granted limit',
    status: 'Status',
    finalStatus: 'Final status',
    endedAt: 'Ended at',
    none: 'not known yet',
    noLimit: 'none',
    noActions: 'There is nothing you can do on this case.',
    notAllowed: 'Only advisors, team leads and the risk team see overdraft requests.',
    notFound: 'There is no such overdraft request.',
    failed: 'The loan service did not answer. Please try again.',
  },
  de: {
    loading: 'Wird geladen…',
    details: 'Überziehungsrahmen',
    overdraftRequest: 'Nummer',
    customer: 'Kunde',
    customerNumber: 'Kundennummer',
    currentAccount: 'Girokonto',
    requestedLimit: 'Gewünschter Rahmen',
    creditScore: 'Score',
    grantedLimit: 'Gewährter Rahmen',
    status: 'Status',
    finalStatus: 'Endstatus',
    endedAt: 'Beendet am',
    none: 'noch nicht bekannt',
    noLimit: 'keiner',
    noActions: 'Hier gibt es nichts zu tun.',
    notAllowed: 'Nur Berater, Teamleiter und das Risikoteam sehen Überziehungsrahmen.',
    notFound: 'Diesen Überziehungsrahmen gibt es nicht.',
    failed: 'Der Kreditservice hat nicht geantwortet. Bitte versuchen Sie es noch einmal.',
  },
};

export type OverdraftTexts = (typeof overdraftTexts)['en'];

/**
 * The texts of the case page of an overdraft request for a language. An unknown language gets English.
 *
 * @param language The language code the cockpit set on the part.
 */
export const overdraftTextsOf = (language: string | undefined): OverdraftTexts =>
  (overdraftTexts[language as Language] ?? overdraftTexts.en) as OverdraftTexts;

const caseTexts = {
  en: {
    loading: 'Loading…',
    details: 'Loan request',
    loanRequest: 'Number',
    customer: 'Customer',
    customerNumber: 'Customer number',
    phone: 'Phone',
    advisor: 'Advisor',
    amount: 'Amount',
    term: 'Term',
    months: 'months',
    purpose: 'Purpose',
    status: 'Status',
    promisedAnswerDate: 'Answer promised by',
    creditScore: 'Credit score',
    riskClass: 'Risk class',
    documents: 'Documents',
    documentType: 'Type',
    archiveReference: 'Reference',
    result: 'Result',
    notChecked: 'not checked yet',
    accepted: 'Accepted',
    rejected: 'Rejected',
    documentTypes: {
      IDENTITY_DOCUMENT: 'Identity document',
      PROOF_OF_INCOME: 'Proof of income',
      BANK_STATEMENTS: 'Bank statements',
      COLLATERAL_DOCUMENT: 'Collateral document',
    } as Record<string, string>,
    reasons: {
      UNREADABLE: 'Unreadable',
      EXPIRED: 'Expired',
      WRONG_PERSON: 'Wrong person',
      INCOMPLETE: 'Incomplete',
      OTHER: 'Other',
    } as Record<string, string>,
    registerMissingDocuments: 'Register missing documents',
    withdrawLoanRequest: 'Withdraw loan request',
    register: {
      hint: 'One row for each document the customer handed in. Only these documents are checked again, what was accepted stays accepted.',
      chooseType: 'Choose a type',
      addRow: 'Add a document',
      removeRow: 'Remove',
      submit: 'Register',
      notification: 'The documents are registered. The back office checks them.',
      problems: {
        MISSING: 'Add at least one document.',
        INCOMPLETE: 'Every document needs a type and a reference.',
        DUPLICATE: 'A reference is there twice, or the case has it already.',
      },
      notAllowed: 'Only advisors and the back office register documents.',
      notWaiting: 'The case does not wait for documents any more.',
      notFound: 'There is no such loan request.',
      failed: 'The loan service did not answer. Please try again.',
    },
    process: 'Process',
    stepPassed: 'passed',
    stepCurrent: 'the case stands here',
    steps: 'Steps',
    step: 'Step',
    started: 'Started',
    ended: 'Ended',
    stepRunning: 'running',
    stepCanceled: 'canceled',
    changes: 'Changes',
    noChanges: 'No change is recorded yet.',
    changesFailed: 'The changes could not be read. Please try again.',
    changedAt: 'When',
    changedBy: 'Who',
    changedWhat: 'What changed',
    theSystem: 'the system',
    removed: '(removed)',
    changeFields: {
      status: 'Status',
      advisor: 'Advisor',
      customerNumber: 'Customer number',
      customerName: 'Customer',
      customerPhone: 'Phone',
      amount: 'Amount',
      termMonths: 'Term (months)',
      purpose: 'Purpose',
      promisedAnswerDate: 'Promised answer date',
      documents: 'Documents',
      creditScore: 'Credit score',
      riskClass: 'Risk class',
      approvalGranted: 'Approved',
      partnerAnswers: 'Partner banks',
      interestRatePercent: 'Interest rate (%)',
      monthlyInstalment: 'Monthly instalment',
      contractSignedAt: 'Contract signed',
      withdrawalPeriodEndsAt: 'End of the withdrawal period',
      withdrawalReason: 'Reason of the withdrawal',
      withdrawnBy: 'Withdrawn by',
      loanAccountNumber: 'Loan account',
      paidOutAt: 'Paid out',
    },
    openTasks: 'Open tasks',
    noOpenTasks: 'The case has no open task.',
    openTasksFailed: 'The open tasks could not be read. Please try again.',
    task: 'Task',
    assignee: 'Assigned to',
    nobody: 'nobody',
    candidateGroups: 'Groups',
    dueDate: 'Due',
    openTask: 'Open',
    finalStatus: 'Final status',
    endedAt: 'Ended at',
    interestRate: 'Interest rate',
    monthlyInstalment: 'Monthly instalment',
    signedOn: 'Signed on',
    withdrawalPeriodEndsAt: 'Withdrawal period ends',
    loanAccountNumber: 'Loan account',
    paidOutAt: 'Paid out at',
    riskAssessment: 'Risk assessment',
    approval: 'Approval',
    decidedBy: 'By',
    recommendation: 'Recommendation',
    decision: 'Decision',
    collateral: 'Collateral',
    comment: 'Comment',
    reason: 'Reason',
    decisions: { APPROVE: 'Approve', REJECT: 'Reject' } as Record<string, string>,
    partnerBanks: 'Partner banks',
    partnerBank: 'Partner bank',
    chosen: 'chosen',
    margin: 'margin',
    validUntil: 'valid until',
    partnerStatus: { ASKED: 'asked, no answer yet', OFFERED: 'Offer', REFUSED: 'Refused', MISSING: 'No answer' } as Record<string, string>,
    actions: 'Actions',
    noActions: 'There is nothing you can do on this case now.',
    changeAdvisor: 'Change advisor',
    newAdvisor: 'New advisor',
    newAdvisorHint: 'The user name of a member of the advisors',
    change: 'Change',
    cancel: 'Cancel',
    changedNotification: 'The advisor is changed.',
    problems: {
      MISSING: 'Enter the user name of the new advisor.',
      SAME: 'This advisor has the case already.',
    },
    notAllowed: 'Only team leads change the advisor.',
    notFound: 'There is no such loan request.',
    hasEnded: 'The case has ended meanwhile. The advisor cannot be changed any more.',
    failed: 'The loan service did not answer. Please try again.',
  },
  de: {
    loading: 'Wird geladen…',
    details: 'Kreditantrag',
    loanRequest: 'Nummer',
    customer: 'Kunde',
    customerNumber: 'Kundennummer',
    phone: 'Telefon',
    advisor: 'Berater',
    amount: 'Betrag',
    term: 'Laufzeit',
    months: 'Monate',
    purpose: 'Verwendungszweck',
    status: 'Status',
    promisedAnswerDate: 'Antwort zugesagt bis',
    creditScore: 'Bonitätsscore',
    riskClass: 'Risikoklasse',
    documents: 'Unterlagen',
    documentType: 'Art',
    archiveReference: 'Nummer',
    result: 'Ergebnis',
    notChecked: 'noch nicht geprüft',
    accepted: 'Akzeptiert',
    rejected: 'Abgelehnt',
    documentTypes: {
      IDENTITY_DOCUMENT: 'Ausweisdokument',
      PROOF_OF_INCOME: 'Einkommensnachweis',
      BANK_STATEMENTS: 'Kontoauszüge',
      COLLATERAL_DOCUMENT: 'Sicherheitenunterlage',
    } as Record<string, string>,
    reasons: {
      UNREADABLE: 'Unleserlich',
      EXPIRED: 'Abgelaufen',
      WRONG_PERSON: 'Falsche Person',
      INCOMPLETE: 'Unvollständig',
      OTHER: 'Sonstiges',
    } as Record<string, string>,
    registerMissingDocuments: 'Fehlende Unterlagen erfassen',
    withdrawLoanRequest: 'Kreditantrag zurückziehen',
    register: {
      hint: 'Eine Zeile je Unterlage, die der Kunde eingereicht hat. Nur diese Unterlagen werden erneut geprüft, was akzeptiert war, bleibt akzeptiert.',
      chooseType: 'Art wählen',
      addRow: 'Unterlage hinzufügen',
      removeRow: 'Entfernen',
      submit: 'Erfassen',
      notification: 'Die Unterlagen sind erfasst. Das Backoffice prüft sie.',
      problems: {
        MISSING: 'Fügen Sie mindestens eine Unterlage hinzu.',
        INCOMPLETE: 'Jede Unterlage braucht eine Art und eine Nummer.',
        DUPLICATE: 'Eine Nummer kommt doppelt vor oder der Fall hat sie schon.',
      },
      notAllowed: 'Nur Berater und das Backoffice erfassen Unterlagen.',
      notWaiting: 'Der Fall wartet nicht mehr auf Unterlagen.',
      notFound: 'Diesen Kreditantrag gibt es nicht.',
      failed: 'Der Kreditservice hat nicht geantwortet. Bitte versuchen Sie es noch einmal.',
    },
    process: 'Prozess',
    stepPassed: 'durchlaufen',
    stepCurrent: 'hier steht der Fall',
    steps: 'Schritte',
    step: 'Schritt',
    started: 'Begonnen',
    ended: 'Beendet',
    stepRunning: 'läuft',
    stepCanceled: 'abgebrochen',
    changes: 'Änderungen',
    noChanges: 'Es ist noch keine Änderung aufgezeichnet.',
    changesFailed: 'Die Änderungen konnten nicht gelesen werden. Bitte versuchen Sie es noch einmal.',
    changedAt: 'Wann',
    changedBy: 'Wer',
    changedWhat: 'Was sich geändert hat',
    theSystem: 'das System',
    removed: '(entfernt)',
    changeFields: {
      status: 'Status',
      advisor: 'Berater',
      customerNumber: 'Kundennummer',
      customerName: 'Kunde',
      customerPhone: 'Telefon',
      amount: 'Betrag',
      termMonths: 'Laufzeit (Monate)',
      purpose: 'Verwendungszweck',
      promisedAnswerDate: 'Zugesagtes Antwortdatum',
      documents: 'Unterlagen',
      creditScore: 'Bonitätsscore',
      riskClass: 'Risikoklasse',
      approvalGranted: 'Genehmigt',
      partnerAnswers: 'Partnerbanken',
      interestRatePercent: 'Zinssatz (%)',
      monthlyInstalment: 'Monatsrate',
      contractSignedAt: 'Vertrag unterschrieben',
      withdrawalPeriodEndsAt: 'Ende der Widerrufsfrist',
      withdrawalReason: 'Grund des Widerrufs',
      withdrawnBy: 'Zurückgezogen von',
      loanAccountNumber: 'Kreditkonto',
      paidOutAt: 'Ausgezahlt',
    },
    openTasks: 'Offene Aufgaben',
    noOpenTasks: 'Der Fall hat keine offene Aufgabe.',
    openTasksFailed: 'Die offenen Aufgaben konnten nicht gelesen werden. Bitte versuchen Sie es noch einmal.',
    task: 'Aufgabe',
    assignee: 'Zugewiesen an',
    nobody: 'niemand',
    candidateGroups: 'Gruppen',
    dueDate: 'Fällig',
    openTask: 'Öffnen',
    finalStatus: 'Endstatus',
    endedAt: 'Beendet am',
    interestRate: 'Zinssatz',
    monthlyInstalment: 'Monatliche Rate',
    signedOn: 'Unterschrieben am',
    withdrawalPeriodEndsAt: 'Widerrufsfrist endet',
    loanAccountNumber: 'Kreditkonto',
    paidOutAt: 'Ausgezahlt am',
    riskAssessment: 'Risikobewertung',
    approval: 'Genehmigung',
    decidedBy: 'Von',
    recommendation: 'Empfehlung',
    decision: 'Entscheidung',
    collateral: 'Sicherheiten',
    comment: 'Kommentar',
    reason: 'Begründung',
    decisions: { APPROVE: 'Genehmigen', REJECT: 'Ablehnen' } as Record<string, string>,
    partnerBanks: 'Partnerbanken',
    partnerBank: 'Partnerbank',
    chosen: 'gewählt',
    margin: 'Marge',
    validUntil: 'gültig bis',
    partnerStatus: { ASKED: 'angefragt, noch keine Antwort', OFFERED: 'Angebot', REFUSED: 'Abgelehnt', MISSING: 'Keine Antwort' } as Record<string, string>,
    actions: 'Aktionen',
    noActions: 'Sie können an diesem Fall jetzt nichts tun.',
    changeAdvisor: 'Berater ändern',
    newAdvisor: 'Neuer Berater',
    newAdvisorHint: 'Der Benutzername eines Mitglieds der Berater',
    change: 'Ändern',
    cancel: 'Abbrechen',
    changedNotification: 'Der Berater ist geändert.',
    problems: {
      MISSING: 'Geben Sie den Benutzernamen des neuen Beraters ein.',
      SAME: 'Dieser Berater hat den Fall schon.',
    },
    notAllowed: 'Nur Teamleiter ändern den Berater.',
    notFound: 'Diesen Kreditantrag gibt es nicht.',
    hasEnded: 'Der Fall ist inzwischen beendet. Der Berater kann nicht mehr geändert werden.',
    failed: 'Der Kreditservice hat nicht geantwortet. Bitte versuchen Sie es noch einmal.',
  },
};

export type CaseTexts = (typeof caseTexts)['en'];

/**
 * The texts of the case page for a language. An unknown language gets English.
 *
 * @param language The language code the cockpit set on the part.
 */
export const caseTextsOf = (language: string | undefined): CaseTexts =>
  (caseTexts[language as Language] ?? caseTexts.en) as CaseTexts;

const assessRiskTexts = {
  en: {
    loading: 'Loading…',
    caseData: 'The loan request',
    loanRequest: 'Loan request',
    customer: 'Customer',
    amount: 'Amount',
    term: 'Term',
    months: 'months',
    purpose: 'Purpose',
    score: 'Credit score',
    riskClass: 'Risk class',
    documents: 'Documents',
    documentType: 'Document type',
    archiveReference: 'Reference in the document archive',
    result: 'Result of the check',
    notChecked: 'Not checked',
    accepted: 'Accepted',
    rejected: 'Rejected',
    recommendation: 'Recommendation',
    approve: 'Approve',
    reject: 'Reject',
    collateral: 'Collateral',
    collateralHint: 'At most 500 characters',
    collateralRequiredForHigh: 'A loan of the risk class High needs collateral.',
    comment: 'Comment',
    commentHint: 'Required, at most 1,000 characters',
    save: 'Save',
    complete: 'Complete',
    saved: 'The draft is saved.',
    completedNotification: 'The risk assessment is recorded.',
    completed: 'This task is completed.',
    riskClasses: {
      LOW: 'Low',
      MEDIUM: 'Medium',
      HIGH: 'High',
      REJECT: 'Reject',
    } as Record<string, string>,
    documentTypes: {
      IDENTITY_DOCUMENT: 'Identity document',
      PROOF_OF_INCOME: 'Proof of income',
      BANK_STATEMENTS: 'Bank statements',
      COLLATERAL_DOCUMENT: 'Collateral document',
    } as Record<string, string>,
    reasons: {
      UNREADABLE: 'Unreadable',
      EXPIRED: 'Expired',
      WRONG_PERSON: 'Wrong person',
      INCOMPLETE: 'Incomplete',
      OTHER: 'Other',
    } as Record<string, string>,
    problems: {
      recommendation: 'Choose approve or reject.',
      collateral: 'A loan of the risk class High needs collateral.',
      comment: 'The comment is required.',
      tooLong: {
        collateral: 'The collateral is too long.',
        comment: 'The comment is too long.',
      },
    },
    notAllowed: 'Only the risk team works on this task.',
    notOpen: 'This task is not open any more.',
    failed: 'The loan service did not answer. Please try again.',
  },
  de: {
    loading: 'Wird geladen…',
    caseData: 'Der Kreditantrag',
    loanRequest: 'Kreditantrag',
    customer: 'Kunde',
    amount: 'Betrag',
    term: 'Laufzeit',
    months: 'Monate',
    purpose: 'Verwendungszweck',
    score: 'Bonitätsscore',
    riskClass: 'Risikoklasse',
    documents: 'Unterlagen',
    documentType: 'Art der Unterlage',
    archiveReference: 'Nummer im Dokumentenarchiv',
    result: 'Ergebnis der Prüfung',
    notChecked: 'Nicht geprüft',
    accepted: 'Angenommen',
    rejected: 'Abgelehnt',
    recommendation: 'Empfehlung',
    approve: 'Genehmigen',
    reject: 'Ablehnen',
    collateral: 'Sicherheiten',
    collateralHint: 'Höchstens 500 Zeichen',
    collateralRequiredForHigh: 'Ein Kredit der Risikoklasse Hoch braucht Sicherheiten.',
    comment: 'Kommentar',
    commentHint: 'Pflichtfeld, höchstens 1.000 Zeichen',
    save: 'Speichern',
    complete: 'Abschließen',
    saved: 'Der Entwurf ist gespeichert.',
    completedNotification: 'Die Risikobewertung ist festgehalten.',
    completed: 'Diese Aufgabe ist erledigt.',
    riskClasses: {
      LOW: 'Niedrig',
      MEDIUM: 'Mittel',
      HIGH: 'Hoch',
      REJECT: 'Ablehnung',
    } as Record<string, string>,
    documentTypes: {
      IDENTITY_DOCUMENT: 'Ausweis',
      PROOF_OF_INCOME: 'Einkommensnachweis',
      BANK_STATEMENTS: 'Kontoauszüge',
      COLLATERAL_DOCUMENT: 'Sicherheitenunterlage',
    } as Record<string, string>,
    reasons: {
      UNREADABLE: 'Unleserlich',
      EXPIRED: 'Abgelaufen',
      WRONG_PERSON: 'Falsche Person',
      INCOMPLETE: 'Unvollständig',
      OTHER: 'Sonstiges',
    } as Record<string, string>,
    problems: {
      recommendation: 'Wählen Sie Genehmigen oder Ablehnen.',
      collateral: 'Ein Kredit der Risikoklasse Hoch braucht Sicherheiten.',
      comment: 'Der Kommentar ist ein Pflichtfeld.',
      tooLong: {
        collateral: 'Die Sicherheiten sind zu lang.',
        comment: 'Der Kommentar ist zu lang.',
      },
    },
    notAllowed: 'Nur das Risikoteam bearbeitet diese Aufgabe.',
    notOpen: 'Diese Aufgabe ist nicht mehr offen.',
    failed: 'Der Kreditservice hat nicht geantwortet. Bitte versuchen Sie es noch einmal.',
  },
};

export type AssessRiskTexts = (typeof assessRiskTexts)['en'];

/**
 * The texts of the form "Assess risk" for a language. An unknown language gets English.
 *
 * @param language The language code the cockpit set on the part.
 */
export const assessRiskTextsOf = (language: string | undefined): AssessRiskTexts =>
  (assessRiskTexts[language as Language] ?? assessRiskTexts.en) as AssessRiskTexts;

const approveLoanTexts = {
  en: {
    loading: 'Loading…',
    caseData: 'The loan request',
    loanRequest: 'Loan request',
    customer: 'Customer',
    amount: 'Amount',
    term: 'Term',
    months: 'months',
    purpose: 'Purpose',
    score: 'Credit score',
    riskClass: 'Risk class',
    documents: 'Documents',
    documentType: 'Document type',
    archiveReference: 'Reference in the document archive',
    result: 'Result of the check',
    notChecked: 'Not checked',
    accepted: 'Accepted',
    rejected: 'Rejected',
    assessment: 'Risk assessment',
    assessedBy: 'Assessed by',
    recommendation: 'Recommendation',
    collateral: 'Collateral',
    comment: 'Comment',
    fourEyes: 'You assessed the risk of this loan or requested it, so you cannot decide about it. Another approver does.',
    decision: 'Decision',
    approve: 'Approve',
    reject: 'Reject',
    reason: 'Reason',
    reasonHint: 'Required for a rejection, at most 1,000 characters',
    save: 'Save',
    complete: 'Complete',
    saved: 'The draft is saved.',
    completedNotification: 'The decision is recorded.',
    completed: 'This task is completed.',
    recommendations: {
      APPROVE: 'Approve',
      REJECT: 'Reject',
    } as Record<string, string>,
    riskClasses: {
      LOW: 'Low',
      MEDIUM: 'Medium',
      HIGH: 'High',
      REJECT: 'Reject',
    } as Record<string, string>,
    documentTypes: {
      IDENTITY_DOCUMENT: 'Identity document',
      PROOF_OF_INCOME: 'Proof of income',
      BANK_STATEMENTS: 'Bank statements',
      COLLATERAL_DOCUMENT: 'Collateral document',
    } as Record<string, string>,
    reasons: {
      UNREADABLE: 'Unreadable',
      EXPIRED: 'Expired',
      WRONG_PERSON: 'Wrong person',
      INCOMPLETE: 'Incomplete',
      OTHER: 'Other',
    } as Record<string, string>,
    problems: {
      decision: 'Choose approve or reject.',
      reason: 'A rejection needs a reason.',
      reasonTooLong: 'The reason is too long.',
    },
    notAllowed: 'Only approvers work on this task, and not the person who assessed the risk or requested the loan.',
    notOpen: 'This task is not open any more.',
    failed: 'The loan service did not answer. Please try again.',
  },
  de: {
    loading: 'Wird geladen…',
    caseData: 'Der Kreditantrag',
    loanRequest: 'Kreditantrag',
    customer: 'Kunde',
    amount: 'Betrag',
    term: 'Laufzeit',
    months: 'Monate',
    purpose: 'Verwendungszweck',
    score: 'Bonitätsscore',
    riskClass: 'Risikoklasse',
    documents: 'Unterlagen',
    documentType: 'Art der Unterlage',
    archiveReference: 'Nummer im Dokumentenarchiv',
    result: 'Ergebnis der Prüfung',
    notChecked: 'Nicht geprüft',
    accepted: 'Angenommen',
    rejected: 'Abgelehnt',
    assessment: 'Risikobewertung',
    assessedBy: 'Bewertet von',
    recommendation: 'Empfehlung',
    collateral: 'Sicherheiten',
    comment: 'Kommentar',
    fourEyes: 'Sie haben das Risiko dieses Kredits bewertet oder ihn beantragt und können deshalb nicht darüber entscheiden. Das tut ein anderer Genehmiger.',
    decision: 'Entscheidung',
    approve: 'Genehmigen',
    reject: 'Ablehnen',
    reason: 'Begründung',
    reasonHint: 'Pflichtfeld bei einer Ablehnung, höchstens 1.000 Zeichen',
    save: 'Speichern',
    complete: 'Abschließen',
    saved: 'Der Entwurf ist gespeichert.',
    completedNotification: 'Die Entscheidung ist festgehalten.',
    completed: 'Diese Aufgabe ist erledigt.',
    recommendations: {
      APPROVE: 'Genehmigen',
      REJECT: 'Ablehnen',
    } as Record<string, string>,
    riskClasses: {
      LOW: 'Niedrig',
      MEDIUM: 'Mittel',
      HIGH: 'Hoch',
      REJECT: 'Ablehnung',
    } as Record<string, string>,
    documentTypes: {
      IDENTITY_DOCUMENT: 'Ausweis',
      PROOF_OF_INCOME: 'Einkommensnachweis',
      BANK_STATEMENTS: 'Kontoauszüge',
      COLLATERAL_DOCUMENT: 'Sicherheitenunterlage',
    } as Record<string, string>,
    reasons: {
      UNREADABLE: 'Unleserlich',
      EXPIRED: 'Abgelaufen',
      WRONG_PERSON: 'Falsche Person',
      INCOMPLETE: 'Unvollständig',
      OTHER: 'Sonstiges',
    } as Record<string, string>,
    problems: {
      decision: 'Wählen Sie Genehmigen oder Ablehnen.',
      reason: 'Eine Ablehnung braucht eine Begründung.',
      reasonTooLong: 'Die Begründung ist zu lang.',
    },
    notAllowed: 'Nur Genehmiger bearbeiten diese Aufgabe, nicht wer das Risiko bewertet oder den Kredit beantragt hat.',
    notOpen: 'Diese Aufgabe ist nicht mehr offen.',
    failed: 'Der Kreditservice hat nicht geantwortet. Bitte versuchen Sie es noch einmal.',
  },
};

export type ApproveLoanTexts = (typeof approveLoanTexts)['en'];

/**
 * The texts of the form "Approve loan" for a language. An unknown language gets English.
 *
 * @param language The language code the cockpit set on the part.
 */
export const approveLoanTextsOf = (language: string | undefined): ApproveLoanTexts =>
  (approveLoanTexts[language as Language] ?? approveLoanTexts.en) as ApproveLoanTexts;

/** Every group of texts, so that a test can compare the languages. */
export const allTexts = { texts, startFormTexts, overdraftFormTexts, withdrawTexts, callCustomerTexts, checkDocumentTexts, checkContractTexts, rateManuallyTexts, creditCheckTexts, overdraftTexts, caseTexts, assessRiskTexts, approveLoanTexts };
