import { Language } from '../types';

export const translations = {
  bn: {
    appName: 'ফি ম্যানেজার',
    appNameEn: 'Fee Manager',
    // Navigation
    navHome: 'হোম',
    navStudents: 'ছাত্রছাত্রী',
    navCollect: 'আদায়',
    navReports: 'রিপোর্ট',
    navSettings: 'সেটিংস',

    // Setup / Blocking states
    configTitle: 'Firebase কনফিগারেশন প্রয়োজন',
    configDesc:
      'শুরু করতে অনুগ্রহ করে src/firebaseConfig.ts ফাইলে আপনার Firebase প্রোজেক্টের তথ্য দিন।',
    updateRequiredTitle: 'অ্যাপ আপডেট করুন',
    updateRequiredDesc:
      'এই ভার্সনটি আর সাপোর্ট করে না। সব ডেটা সুরক্ষিত রাখতে অনুগ্রহ করে অ্যাপের নতুন ভার্সন ব্যবহার করুন।',
    accountNotActive: 'আপনার অ্যাকাউন্টটি সক্রিয় নয়। অ্যাডমিনের সাথে যোগাযোগ করুন।',
    studentViewSoonTitle: 'আপনার ভিউ শীঘ্রই আসছে',
    studentViewSoonDesc:
      'ছাত্রছাত্রীদের জন্য পোর্টাল তৈরি হচ্ছে। শীঘ্রই আপনি এখান থেকে নিজের বকেয়া ও রসিদ দেখতে পারবেন।',

    // Auth
    loginTitle: 'ফি ম্যানেজার',
    loginSubtitle: 'আপনার কোচিং সেন্টারের অ্যাকাউন্টে লগইন করুন',
    emailLabel: 'ইমেইল',
    emailPlaceholder: 'name@example.com',
    passwordLabel: 'পাসওয়ার্ড',
    passwordPlaceholder: 'পাসওয়ার্ড লিখুন',
    showPassword: 'পাসওয়ার্ড দেখান',
    hidePassword: 'পাসওয়ার্ড লুকান',
    loginButton: 'লগইন করুন',
    loggingIn: 'লগইন হচ্ছে...',
    logout: 'লগআউট',
    logoutConfirmTitle: 'লগআউট করবেন?',
    logoutConfirmDesc: 'আপনি কি অ্যাকাউন্ট থেকে বেরিয়ে যেতে চান?',

    // Errors
    errRequiredFields: 'অনুগ্রহ করে সব জরুরি তথ্য পূরণ করুন।',
    errInvalidEmail: 'সঠিক ইমেইল ঠিকানা লিখুন।',
    errWrongCredentials: 'ইমেইল বা পাসওয়ার্ড ভুল হয়েছে।',
    errTooManyRequests: 'অনেকবার ভুল চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
    errNetwork: 'ইন্টারনেট সংযোগ পরীক্ষা করুন এবং আবার চেষ্টা করুন।',
    errEmailInUse: 'এই ইমেইল দিয়ে ইতিমধ্যেই একটি অ্যাকাউন্ট আছে।',
    errWeakPassword: 'পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে।',
    errDuplicateRoll: 'এই ক্লাসে এই রোল নম্বরটি ইতিমধ্যেই আছে।',
    errPermission: 'এই কাজের জন্য আপনার অনুমতি নেই।',
    errUpdateRequired: 'অ্যাপ আপডেট প্রয়োজন। লেখা বন্ধ আছে।',
    errGeneric: 'কিছু একটা সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।',

    // Home
    totalStudents: 'মোট ছাত্রছাত্রী',
    totalDues: 'মোট বকেয়া',
    collectedThisMonth: 'এই মাসে আদায়',
    comingSoonShort: 'শীঘ্রই আসছে',
    classesHeading: 'ক্লাস সমূহ',
    studentsCountLabel: 'জন ছাত্রছাত্রী',
    duesLabel: 'বকেয়া',
    noClassesTitle: 'এখনো কোনো ক্লাস নেই',
    noClassesDescAdmin: 'সেটিংস থেকে আপনার প্রথম ক্লাস যোগ করুন।',
    noClassesDescTeacher: 'আপনাকে এখনো কোনো ক্লাসের দায়িত্ব দেওয়া হয়নি।',
    goToSettings: 'সেটিংসে যান',

    // Students
    searchPlaceholder: 'নাম, অভিভাবক, ফোন বা রোল দিয়ে খুঁজুন...',
    allClasses: 'সব ক্লাস',
    statusPaid: 'পরিশোধিত',
    statusDue: 'বকেয়া',
    rollLabel: 'রোল',
    guardianLabel: 'অভিভাবক',
    addStudent: 'নতুন ছাত্রছাত্রী',
    noStudentsTitle: 'কোনো ছাত্রছাত্রী পাওয়া যায়নি',
    noStudentsDesc: 'ফিল্টার বদলে দেখুন অথবা নতুন ছাত্রছাত্রী যোগ করুন।',
    readOnlyBadge: 'শুধুমাত্র দেখার অনুমতি',
    openAction: 'খুলুন',
    actionsColumn: 'কাজ',
    statusColumn: 'অবস্থা',
    expandView: 'বড় করে দেখুন',
    collapseView: 'প্যানেলে দেখুন',

    // Student Detail
    studentDetails: 'ছাত্রছাত্রীর তথ্য',
    currentBalance: 'বর্তমান বকেয়া',
    monthlyFeeLabel: 'মাসিক ফি',
    phoneLabel: 'ফোন নম্বর',
    classLabel: 'ক্লাস',
    joinDateLabel: 'ভর্তির তারিখ',
    editButton: 'তথ্য বদলান',
    moveClassButton: 'ক্লাস বদলান',
    deactivateButton: 'নিষ্ক্রিয় করুন',
    statementHeading: 'হিসাব বিবরণী (চার্জ)',
    noChargesText: 'কোনো চার্জ পাওয়া যায়নি।',
    chargeOpening: 'শুরুর বকেয়া',
    chargeMonthly: 'মাসিক ফি',
    chargeDiscount: 'ছাড়',
    chargeAdjustment: 'সমন্বয়',
    deactivateStudentTitle: 'ছাত্রছাত্রী নিষ্ক্রিয় করবেন?',
    deactivateStudentDesc:
      'নিষ্ক্রিয় করলে তিনি সক্রিয় তালিকা থেকে সরে যাবেন এবং তাঁর বকেয়া ক্লাসের মোট হিসাব থেকে বাদ যাবে।',

    // Add / Edit Student Form
    editStudentTitle: 'তথ্য সংশোধন',
    addStudentTitle: 'নতুন ছাত্রছাত্রী যোগ করুন',
    studentNameLabel: 'ছাত্রছাত্রীর নাম',
    guardianNameLabel: 'অভিভাবকের নাম',
    selectClassLabel: 'ক্লাস নির্বাচন করুন',
    rollNumberLabel: 'রোল নম্বর',
    openingDuesLabel: 'শুরুর বকেয়া (ঐচ্ছিক, ₹)',
    openingDuesHint: 'আগের কোনো বকেয়া থাকলে লিখুন',
    saveButton: 'সংরক্ষণ করুন',
    savingButton: 'সংরক্ষণ হচ্ছে...',
    cancelButton: 'বাতিল',
    confirmButton: 'নিশ্চিত করুন',
    backButton: 'ফিরুন',

    // Move Class Modal
    moveClassTitle: 'অন্য ক্লাসে স্থানান্তর',
    currentClassLabel: 'বর্তমান ক্লাস',
    targetClassLabel: 'নতুন ক্লাস',
    newRollLabel: 'নতুন ক্লাসে রোল নম্বর',
    moveConfirmButton: 'স্থানান্তর করুন',

    // Collect & Reports
    collectSoonTitle: 'ফি আদায় শীঘ্রই আসছে',
    collectSoonDesc: 'পরবর্তী আপডেটে এখান থেকে ফি নেওয়া ও রসিদ তৈরি করা যাবে।',
    reportsSoonTitle: 'রিপোর্ট শীঘ্রই আসছে',
    reportsSoonDesc: 'মাসিক আদায়, বকেয়া তালিকা ও অন্যান্য রিপোর্ট এখানে দেখা যাবে।',

    // Settings
    settingsTitle: 'সেটিংস',
    instituteProfileTitle: 'প্রতিষ্ঠানের তথ্য',
    instituteNameLabel: 'প্রতিষ্ঠানের নাম',
    instituteAddressLabel: 'ঠিকানা',
    institutePhoneLabel: 'যোগাযোগের নম্বর',
    savedToast: 'সফলভাবে সংরক্ষিত হয়েছে।',
    classesManagementTitle: 'ক্লাস পরিচালনা',
    addClassButton: 'নতুন ক্লাস যোগ',
    classNameLabel: 'ক্লাসের নাম',
    defaultMonthlyFeeLabel: 'নির্ধারিত মাসিক ফি (₹)',
    editClassTitle: 'ক্লাস সংশোধন',
    addClassTitle: 'নতুন ক্লাস',
    deactivateClassTitle: 'ক্লাস নিষ্ক্রিয় করবেন?',
    deactivateClassDesc:
      'এই ক্লাসে সক্রিয় ছাত্রছাত্রী থাকলে আগে তাদের অন্য ক্লাসে সরিয়ে নেওয়া ভালো। আপনি কি নিশ্চিত?',
    inactiveLabel: 'নিষ্ক্রিয়',
    reactivateButton: 'সক্রিয় করুন',

    // Users Management
    usersManagementTitle: 'ব্যবহারকারী (শিক্ষক ও অ্যাডমিন)',
    createTeacherButton: 'নতুন শিক্ষক অ্যাকাউন্ট',
    teacherNameLabel: 'শিক্ষকের নাম',
    assignClassesLabel: 'নির্ধারিত ক্লাস',
    noAssignedClasses: 'কোনো ক্লাস নির্ধারিত নেই',
    roleAdmin: 'অ্যাডমিন',
    roleTeacher: 'শিক্ষক',
    roleStudent: 'ছাত্রছাত্রী',
    editUserTitle: 'শিক্ষকের তথ্য ও ক্লাস',
    deactivateUserTitle: 'ব্যবহারকারী নিষ্ক্রিয় করবেন?',
    deactivateUserDesc: 'নিষ্ক্রিয় করলে এই ব্যবহারকারী আর লগইন করতে পারবেন না।',
    activeLabel: 'সক্রিয়',
    userStatusInactive: 'নিষ্ক্রিয়',

    // Language & PWA
    languageTitle: 'ভাষা / Language',
    bengaliLabel: 'বাংলা',
    englishLabel: 'English',
    installAppButton: 'অ্যাপ ইনস্টল করুন',
    installIOSButton: 'iPhone-এ ইনস্টল করুন',
    installIOSTitle: 'iPhone / iPad-এ ইনস্টল',
    installIOSSteps:
      '১. Safari-র নিচে Share বোতামে ট্যাপ করুন।\n২. নিচে স্ক্রল করে "Add to Home Screen"-এ ট্যাপ করুন।',
    closeButton: 'বন্ধ করুন',
    offlineBanner: 'অফলাইন মোড — সংরক্ষিত ডেটা দেখানো হচ্ছে',

    // Offline-first & sync
    errNeedsInternet: 'এই কাজের জন্য ইন্টারনেট প্রয়োজন।',
    needsInternetLabel: 'ইন্টারনেট প্রয়োজন',
    downloadingDataTitle: 'আপনার ডেটা ডাউনলোড হচ্ছে...',
    downloadingDataDesc: 'প্রথমবার অফলাইনে ব্যবহারের জন্য সব তথ্য সংরক্ষণ করা হচ্ছে।',
    readyForOfflineTitle: 'অফলাইন ব্যবহারের জন্য প্রস্তুত',
    internetNeededOnceTitle: 'ডেটা ডাউনলোডের জন্য ইন্টারনেট প্রয়োজন',
    internetNeededOnceDesc:
      'অফলাইনে ব্যবহার শুরু করতে অন্তত একবার ইন্টারনেট সংযোগ দিয়ে আপনার ডেটা ডাউনলোড করতে হবে।',
    retryButton: 'আবার চেষ্টা করুন',
    continueButton: 'চালিয়ে যান',
    statusOnline: 'অনলাইন',
    statusOffline: 'অফলাইন',
    pendingChangesSingular: '১টি পরিবর্তন সিঙ্কের অপেক্ষায়',
    pendingChangesPlural: '{count}টি পরিবর্তন সিঙ্কের অপেক্ষায়',
    allSyncedLabel: 'সব সিঙ্ক হয়েছে',
    recordPendingTooltip: 'সিঙ্কের অপেক্ষায়',
    recordSyncedTooltip: 'সিঙ্ক হয়েছে',
    newVersionAvailable: 'নতুন ভার্সন পাওয়া গেছে',
    reloadButton: 'রিলোড করুন',
    lastSyncedLabel: 'শেষ সিঙ্ক',
    neverSyncedLabel: 'কখনো সিঙ্ক হয়নি',
    syncNowButton: 'এখনই সিঙ্ক করুন',
    checkVersionButton: 'ভার্সন যাচাই করুন',
    versionUpToDate: 'অ্যাপটি হালনাগাদ আছে।',
    clearDataButton: 'অফলাইন ডেটা মুছুন',
    clearDataConfirmTitle: 'অফলাইন ডেটা মুছবেন?',
    clearDataConfirmDesc:
      'এতে ডিভাইসে সংরক্ষিত সব ডেটা মুছে যাবে এবং আবার লগইন করতে হবে।',
    unsyncedWarningPrefix: '{count}টি পরিবর্তন এখনো সিঙ্ক হয়নি এবং মুছে যাবে। ',

    // Recalculate balances
    recalculateTitle: 'বকেয়া পুনরায় হিসাব করুন',
    recalculateDesc:
      'চার্জ এবং পেমেন্ট অনুযায়ী সব ছাত্রছাত্রী ও ক্লাসের বকেয়া যাচাই ও ঠিক করুন।',
    scanDifferencesButton: 'পার্থক্য খুঁজুন',
    scanningLabel: 'যাচাই হচ্ছে...',
    noDifferencesFound: 'সব ছাত্রছাত্রী ও ক্লাসের বকেয়া একদম সঠিক আছে।',
    studentDifferencesHeading: 'ছাত্রছাত্রীর বকেয়ায় পার্থক্য',
    classDifferencesHeading: 'ক্লাসের মোট বকেয়ায় পার্থক্য',
    oldLabel: 'আগের',
    newLabel: 'নতুন',
    applyFixButton: 'পার্থক্য ঠিক করুন',
    fixingLabel: 'ঠিক করা হচ্ছে...',
    recalculateConfirmTitle: 'বকেয়া আপডেট নিশ্চিত করুন',
    recalculateConfirmDesc:
      '{students} জন ছাত্রছাত্রী এবং {classes}টি ক্লাসের বকেয়া পরিবর্তন করা হবে। আপনি কি নিশ্চিত?',
    recalculateSuccess: 'সব বকেয়া সফলভাবে ঠিক করা হয়েছে।',
  },
  en: {
    appName: 'Fee Manager',
    appNameEn: 'Fee Manager',
    // Navigation
    navHome: 'Home',
    navStudents: 'Students',
    navCollect: 'Collect',
    navReports: 'Reports',
    navSettings: 'Settings',

    // Setup / Blocking states
    configTitle: 'Firebase Config Needed',
    configDesc:
      'Please add your Firebase project credentials inside src/firebaseConfig.ts to get started.',
    updateRequiredTitle: 'Please update the app',
    updateRequiredDesc:
      'This app version is no longer supported. Please update to the latest version to continue.',
    accountNotActive: 'Account not active. Please contact the administrator.',
    studentViewSoonTitle: 'Your view is coming soon',
    studentViewSoonDesc:
      'The student portal is being prepared. Soon you will be able to check your dues and receipts here.',

    // Auth
    loginTitle: 'Fee Manager',
    loginSubtitle: 'Sign in to your coaching center account',
    emailLabel: 'Email',
    emailPlaceholder: 'name@example.com',
    passwordLabel: 'Password',
    passwordPlaceholder: 'Enter password',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    loginButton: 'Sign In',
    loggingIn: 'Signing in...',
    logout: 'Logout',
    logoutConfirmTitle: 'Log out?',
    logoutConfirmDesc: 'Are you sure you want to sign out of this account?',

    // Errors
    errRequiredFields: 'Please fill in all required fields.',
    errInvalidEmail: 'Please enter a valid email address.',
    errWrongCredentials: 'Incorrect email or password.',
    errTooManyRequests: 'Too many failed attempts. Please try again shortly.',
    errNetwork: 'Network error. Please check your connection and try again.',
    errEmailInUse: 'An account with this email already exists.',
    errWeakPassword: 'Password must be at least 6 characters.',
    errDuplicateRoll: 'This roll number is already taken in this class.',
    errPermission: 'You do not have permission for this action.',
    errUpdateRequired: 'Please update the app. Writes are disabled.',
    errGeneric: 'Something went wrong. Please try again.',

    // Home
    totalStudents: 'Active Students',
    totalDues: 'Total Dues',
    collectedThisMonth: 'Collected This Month',
    comingSoonShort: 'Coming soon',
    classesHeading: 'Classes',
    studentsCountLabel: 'students',
    duesLabel: 'Dues',
    noClassesTitle: 'No classes yet',
    noClassesDescAdmin: 'Add your first class in Settings.',
    noClassesDescTeacher: 'No classes have been assigned to your account yet.',
    goToSettings: 'Open Settings',

    // Students
    searchPlaceholder: 'Search name, guardian, phone or roll...',
    allClasses: 'All Classes',
    statusPaid: 'Paid',
    statusDue: 'Due',
    rollLabel: 'Roll',
    guardianLabel: 'Guardian',
    addStudent: 'Add Student',
    noStudentsTitle: 'No students found',
    noStudentsDesc: 'Try clearing filters or add a new student.',
    readOnlyBadge: 'View only',
    openAction: 'Open',
    actionsColumn: 'Action',
    statusColumn: 'Status',
    expandView: 'Expand view',
    collapseView: 'Side panel',

    // Student Detail
    studentDetails: 'Student Details',
    currentBalance: 'Current Dues',
    monthlyFeeLabel: 'Monthly Fee',
    phoneLabel: 'Phone',
    classLabel: 'Class',
    joinDateLabel: 'Joining Date',
    editButton: 'Edit',
    moveClassButton: 'Move Class',
    deactivateButton: 'Deactivate',
    statementHeading: 'Statement (Charges)',
    noChargesText: 'No charges recorded yet.',
    chargeOpening: 'Opening Dues',
    chargeMonthly: 'Monthly Fee',
    chargeDiscount: 'Discount',
    chargeAdjustment: 'Adjustment',
    deactivateStudentTitle: 'Deactivate student?',
    deactivateStudentDesc:
      'This will remove the student from active lists and subtract their balance from the class total.',

    // Add / Edit Student Form
    editStudentTitle: 'Edit Student',
    addStudentTitle: 'Add Student',
    studentNameLabel: 'Student Name',
    guardianNameLabel: 'Guardian Name',
    selectClassLabel: 'Class',
    rollNumberLabel: 'Roll Number',
    openingDuesLabel: 'Opening Dues (Optional, ₹)',
    openingDuesHint: 'Enter any previous pending dues',
    saveButton: 'Save',
    savingButton: 'Saving...',
    cancelButton: 'Cancel',
    confirmButton: 'Confirm',
    backButton: 'Back',

    // Move Class Modal
    moveClassTitle: 'Move to Another Class',
    currentClassLabel: 'Current Class',
    targetClassLabel: 'New Class',
    newRollLabel: 'Roll Number in New Class',
    moveConfirmButton: 'Move Student',

    // Collect & Reports
    collectSoonTitle: 'Coming soon',
    collectSoonDesc: 'Fee collection and receipt generation will be added in the next update.',
    reportsSoonTitle: 'Coming soon',
    reportsSoonDesc: 'Monthly collection summaries and dues reports will appear here.',

    // Settings
    settingsTitle: 'Settings',
    instituteProfileTitle: 'Institute Profile',
    instituteNameLabel: 'Institute Name',
    instituteAddressLabel: 'Address',
    institutePhoneLabel: 'Phone Number',
    savedToast: 'Saved successfully.',
    classesManagementTitle: 'Classes Management',
    addClassButton: 'Add Class',
    classNameLabel: 'Class Name',
    defaultMonthlyFeeLabel: 'Default Monthly Fee (₹)',
    editClassTitle: 'Edit Class',
    addClassTitle: 'Add Class',
    deactivateClassTitle: 'Deactivate class?',
    deactivateClassDesc:
      'Make sure active students are moved first if needed. Do you want to deactivate this class?',
    inactiveLabel: 'Inactive',
    reactivateButton: 'Reactivate',

    // Users Management
    usersManagementTitle: 'Users (Teachers & Admins)',
    createTeacherButton: 'Add Teacher Account',
    teacherNameLabel: 'Teacher Name',
    assignClassesLabel: 'Assigned Classes',
    noAssignedClasses: 'No classes assigned',
    roleAdmin: 'Admin',
    roleTeacher: 'Teacher',
    roleStudent: 'Student',
    editUserTitle: 'Edit Teacher & Classes',
    deactivateUserTitle: 'Deactivate user?',
    deactivateUserDesc: 'Deactivated users will not be able to sign in.',
    activeLabel: 'Active',
    userStatusInactive: 'Inactive',

    // Language & PWA
    languageTitle: 'Language / ভাষা',
    bengaliLabel: 'বাংলা',
    englishLabel: 'English',
    installAppButton: 'Install App',
    installIOSButton: 'Install on iPhone',
    installIOSTitle: 'Install on iPhone / iPad',
    installIOSSteps:
      '1. Tap the Share button in Safari.\n2. Scroll down and tap "Add to Home Screen".',
    closeButton: 'Close',
    offlineBanner: 'Offline Mode — Showing cached data',

    // Offline-first & sync
    errNeedsInternet: 'Needs internet connection for this action.',
    needsInternetLabel: 'Needs internet',
    downloadingDataTitle: 'Downloading your data...',
    downloadingDataDesc: 'Saving records locally so the app works offline.',
    readyForOfflineTitle: 'Ready for offline use',
    internetNeededOnceTitle: 'Internet is needed once to download your data',
    internetNeededOnceDesc:
      'Connect to the internet once to download your records before using the app offline.',
    retryButton: 'Try Again',
    continueButton: 'Continue',
    statusOnline: 'Online',
    statusOffline: 'Offline',
    pendingChangesSingular: '1 change waiting to sync',
    pendingChangesPlural: '{count} changes waiting to sync',
    allSyncedLabel: 'All synced',
    recordPendingTooltip: 'Waiting to sync',
    recordSyncedTooltip: 'Synced',
    newVersionAvailable: 'New version available',
    reloadButton: 'Reload',
    lastSyncedLabel: 'Last synced',
    neverSyncedLabel: 'Never synced',
    syncNowButton: 'Sync now',
    checkVersionButton: 'Refresh version check',
    versionUpToDate: 'App version is up to date.',
    clearDataButton: 'Clear offline data',
    clearDataConfirmTitle: 'Clear offline data?',
    clearDataConfirmDesc:
      'This removes cached records from this device and signs you out.',
    unsyncedWarningPrefix: '{count} changes are not synced yet and will be lost. ',

    // Recalculate balances
    recalculateTitle: 'Recalculate balances',
    recalculateDesc:
      'Recompute each student balance and class totalDues from charges and payments.',
    scanDifferencesButton: 'Check differences',
    scanningLabel: 'Checking...',
    noDifferencesFound: 'All student balances and class totals match.',
    studentDifferencesHeading: 'Student balance differences',
    classDifferencesHeading: 'Class total differences',
    oldLabel: 'Old',
    newLabel: 'New',
    applyFixButton: 'Fix balances',
    fixingLabel: 'Fixing...',
    recalculateConfirmTitle: 'Apply balance updates?',
    recalculateConfirmDesc:
      'Update balances for {students} student(s) and totals for {classes} class(es). Continue?',
    recalculateSuccess: 'Balances updated successfully.',
  },
} as const;

export type TranslationKey = keyof typeof translations.bn;

export function formatRupees(amount: number): string {
  const num = Math.round(amount);
  const absFormatted = new Intl.NumberFormat('en-IN').format(Math.abs(num));
  return num < 0 ? `-₹${absFormatted}` : `₹${absFormatted}`;
}

export function todayISO(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getFriendlyErrorMessage(err: unknown, lang: Language): string {
  const t = translations[lang];
  const msg = err instanceof Error ? err.message : String(err);
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code: string }).code) : '';

  if (msg === 'ACCOUNT_NOT_ACTIVE') return t.accountNotActive;
  if (msg === 'DUPLICATE_ROLL') return t.errDuplicateRoll;
  if (msg === 'APP_UPDATE_REQUIRED') return t.errUpdateRequired;
  if (msg === 'NEEDS_INTERNET') return t.errNeedsInternet;

  switch (code) {
    case 'auth/invalid-email':
      return t.errInvalidEmail;
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return t.errWrongCredentials;
    case 'auth/too-many-requests':
      return t.errTooManyRequests;
    case 'auth/network-request-failed':
      return t.errNetwork;
    case 'auth/email-already-in-use':
      return t.errEmailInUse;
    case 'auth/weak-password':
      return t.errWeakPassword;
    case 'permission-denied':
      return t.errPermission;
    default:
      return t.errGeneric;
  }
}
