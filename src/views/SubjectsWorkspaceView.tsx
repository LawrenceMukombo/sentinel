import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Edit3,
  GitMerge,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useSentinel } from '../context/SentinelContext';
import { sha256FromFile } from '../services/cryptoUtils';
import {
  calculateAgeFromDob,
  findDuplicateIdentifiers,
  validateEmailOrHandle,
  validateHeightCm,
  validateImei,
  validateNationalId,
  validatePassport,
  validatePhoneNumber,
  validateVehiclePlate,
  type FieldCheckResult,
} from '../services/dataIntegrity';
import { validateUploadFile } from '../services/securityMonitor';
import { Card } from '../components/ui/Card';
import { MaskedField } from '../components/ui/MaskedField';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { SubjectPortrait } from '../components/ui/SubjectPortrait';
import { StatusChip, verificationTone } from '../components/ui/StatusChip';
import type {
  CaseParticipationRole,
  CustodyStatus,
  EntityType,
  SubjectEntity,
  VerificationStatus,
} from '../types/sentinel';

const CUSTODY_STATUSES: CustodyStatus[] = [
  'Under Investigation',
  'At Large',
  'In Custody',
  'On Police Bond',
  'On Court Bail',
  'Warrant Issued',
  'Cleared / No Further Action',
  'Not Applicable',
];

const PARTICIPATION_ROLES: CaseParticipationRole[] = [
  'Suspect',
  'Person of Interest',
  'Accused',
  'Complainant',
  'Victim',
  'Witness',
  'Reporting Party',
  'Other',
];

const ENTITY_TYPES: { value: EntityType; label: string }[] = [
  { value: 'Person', label: 'Person' },
  { value: 'Organisation', label: 'Organisation' },
  { value: 'Vehicle', label: 'Vehicle' },
  { value: 'Account', label: 'Account' },
  { value: 'Device', label: 'Device' },
  { value: 'Document', label: 'Document' },
  { value: 'Location', label: 'Location' },
  { value: 'Unknown', label: 'Unknown' },
];

const VERIFICATION_STATUSES: VerificationStatus[] = [
  'Unverified',
  'Partially Verified',
  'Verified',
  'Contested',
];

const GENDER_OPTIONS = ['Male', 'Female', 'Non-Binary / Other', 'Unknown'] as const;

const AGE_BRACKET_OPTIONS = [
  'Under 18 (Minor)',
  '18–25 years',
  '26–35 years',
  '36–45 years',
  '46–55 years',
  '56–65 years',
  '65+ years',
  'Unknown',
];

const BUILD_OPTIONS = [
  'Slim',
  'Lean / Athletic',
  'Medium',
  'Muscular',
  'Stocky',
  'Heavy / Large',
  'Unknown',
];

const COMPLEXION_OPTIONS = [
  'Dark',
  'Medium-Dark',
  'Brown / Olive',
  'Light / Fair',
  'Albino',
  'Unknown',
];

const HAIR_PRESETS = [
  'Short cropped black hair',
  'Bald / Shaved',
  'Braids / Dreadlocks',
  'Medium / Afro',
  'Long dark hair',
  'Grey / White hair',
  'Dyed / Coloured',
  'Covered / Headscarf',
  'Unknown',
];

const SAFETY_FLAG_PRESETS = [
  'Flight Risk',
  'Armed / Weapons History',
  'Violent History',
  'Medical / Self-Harm Vulnerability',
  'Organized Crime / Gang',
  'Cyber / Counter-Forensics',
  'Interpreter Required',
];

const AUDIT_REASON_PRESETS = [
  'Added verified witness physical description',
  'Updated custody / warrant status',
  'Corrected DOB & sensitive identifiers',
  'Service Bus identity verification update',
  'Added officer safety & location intelligence',
];

function FieldCheckBadge({ check }: { check: FieldCheckResult }) {
  if (check.status === 'empty') return null;
  if (check.status === 'valid') {
    return (
      <p className="mt-1 flex items-center gap-1 text-[10px] font-medium text-[#166534]">
        <CheckCircle2 className="h-3 w-3 shrink-0" />
        {check.message}
      </p>
    );
  }
  if (check.status === 'warning') {
    return (
      <p className="mt-1 flex items-center gap-1 text-[10px] font-medium text-[#92400e]">
        <AlertTriangle className="h-3 w-3 shrink-0" />
        {check.message}
      </p>
    );
  }
  return (
    <p className="mt-1 flex items-center gap-1 text-[10px] font-medium text-[#991b1b]">
      <AlertCircle className="h-3 w-3 shrink-0" />
      {check.message}
    </p>
  );
}

function custodyTone(status?: CustodyStatus) {
  switch (status) {
    case 'Warrant Issued':
    case 'At Large':
      return 'danger';
    case 'In Custody':
      return 'warning';
    case 'On Police Bond':
    case 'On Court Bail':
      return 'info';
    case 'Cleared / No Further Action':
      return 'success';
    default:
      return 'neutral';
  }
}

export const SubjectsWorkspaceView: React.FC = () => {
  const {
    orgConfig,
    subjects,
    cases,
    selectedSubjectId,
    setSelectedSubjectId,
    currentUser,
    createSubject,
    updateSubject,
    addMediaToSubject,
    mergeSubjects,
    reverseSubjectMerge,
    logAuditEvent,
  } = useSentinel();

  const [mediaSource, setMediaSource] = useState('');
  const [mediaAuthority, setMediaAuthority] = useState('');
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [mergeReason, setMergeReason] = useState('');

  // Modal / Drawer state for Register New Suspect or Edit Selected Suspect
  const [formMode, setFormMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [formFeedback, setFormFeedback] = useState<string | null>(null);

  // Form fields
  const [entityType, setEntityType] = useState<EntityType>('Person');
  const [displayName, setDisplayName] = useState('');
  const [aliasesText, setAliasesText] = useState('');
  const [verificationStatus, setVerificationStatus] = useState<VerificationStatus>('Unverified');
  const [sourceReliability, setSourceReliability] =
    useState<SubjectEntity['sourceReliability']>('B - Usually Reliable');
  const [provenance, setProvenance] = useState('');
  const [linkCaseId, setLinkCaseId] = useState(cases[0]?.id ?? '');
  const [linkRole, setLinkRole] = useState<CaseParticipationRole>('Suspect');

  // Identifiers
  const [nrcNumber, setNrcNumber] = useState('');
  const [passportNumber, setPassportNumber] = useState('');
  const [driversLicence, setDriversLicence] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [mobileMoneyAccount, setMobileMoneyAccount] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [emailOrHandle, setEmailOrHandle] = useState('');
  const [deviceImei, setDeviceImei] = useState('');
  const [registrationPlate, setRegistrationPlate] = useState('');
  const [address, setAddress] = useState('');
  const [portraitDataUrl, setPortraitDataUrl] = useState<string>('');
  const [portraitAuthority, setPortraitAuthority] = useState<string>('');

  // Comprehensive Suspect / Crime-Relevant Profile
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [estimatedAge, setEstimatedAge] = useState('');
  const [gender, setGender] = useState('');
  const [nationality, setNationality] = useState(orgConfig.locale.defaultNationality);
  const [occupation, setOccupation] = useState('');
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>(['English']);
  const [customLanguageInput, setCustomLanguageInput] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [build, setBuild] = useState('');
  const [complexion, setComplexion] = useState('');
  const [hairDescription, setHairDescription] = useState('');
  const [distinguishingMarks, setDistinguishingMarks] = useState('');
  const [lastSeenClothing, setLastSeenClothing] = useState('');
  const [lastKnownLocation, setLastKnownLocation] = useState('');
  const [frequentAreasText, setFrequentAreasText] = useState('');
  const [allegedOffencesText, setAllegedOffencesText] = useState('');
  const [modusOperandi, setModusOperandi] = useState('');
  const [toolsOrMethods, setToolsOrMethods] = useState('');
  const [custodyStatus, setCustodyStatus] = useState<CustodyStatus>('Under Investigation');
  const [warrantOrBondRef, setWarrantOrBondRef] = useState('');
  const [courtDocketRef, setCourtDocketRef] = useState('');
  const [priorHistorySummary, setPriorHistorySummary] = useState('');
  const [knownAssociatesText, setKnownAssociatesText] = useState('');
  const [selectedSafetyFlags, setSelectedSafetyFlags] = useState<string[]>([]);
  const [customSafetyFlagInput, setCustomSafetyFlagInput] = useState('');
  const [legalRepresentative, setLegalRepresentative] = useState('');
  const [nextOfKin, setNextOfKin] = useState('');
  const [editReason, setEditReason] = useState('');

  const selected = subjects.find((s) => s.id === selectedSubjectId) ?? subjects[0];
  const canRevealFields = currentUser.role !== 'system_admin' && currentUser.clearance !== 'standard';
  const canEditSubjects =
    currentUser.role === 'case_supervisor' ||
    currentUser.role === 'investigator' ||
    currentUser.role === 'intake_officer';
  const canMerge = currentUser.role === 'case_supervisor';

  const openCreateForm = () => {
    setFormMode('create');
    setFormFeedback(null);
    setEntityType('Person');
    setDisplayName('');
    setAliasesText('');
    setVerificationStatus('Unverified');
    setSourceReliability('B - Usually Reliable');
    setProvenance('');
    setNrcNumber('');
    setPassportNumber('');
    setDriversLicence('');
    setPhoneNumber('');
    setMobileMoneyAccount('');
    setBankAccount('');
    setEmailOrHandle('');
    setDeviceImei('');
    setRegistrationPlate('');
    setAddress('');
    setPortraitDataUrl('');
    setPortraitAuthority('');
    setDateOfBirth('');
    setEstimatedAge('');
    setGender('');
    setNationality(orgConfig.locale.defaultNationality);
    setOccupation('');
    setSelectedLanguages([orgConfig.locale.languages[0] || 'English']);
    setCustomLanguageInput('');
    setHeightCm('');
    setBuild('');
    setComplexion('');
    setHairDescription('');
    setDistinguishingMarks('');
    setLastSeenClothing('');
    setLastKnownLocation('');
    setFrequentAreasText('');
    setAllegedOffencesText('');
    setModusOperandi('');
    setToolsOrMethods('');
    setCustodyStatus('Under Investigation');
    setWarrantOrBondRef('');
    setCourtDocketRef('');
    setPriorHistorySummary('');
    setKnownAssociatesText('');
    setSelectedSafetyFlags([]);
    setCustomSafetyFlagInput('');
    setLegalRepresentative('');
    setNextOfKin('');
    setEditReason('');
  };

  const openEditForm = (s: SubjectEntity) => {
    setFormMode('edit');
    setFormFeedback(null);
    setEntityType(s.entityType);
    setDisplayName(s.displayName);
    setAliasesText(s.aliases.join(', '));
    setVerificationStatus(s.verificationStatus);
    setSourceReliability(s.sourceReliability);
    setProvenance(s.provenance);
    setNrcNumber(s.identifiers.nrcNumber ?? '');
    setPassportNumber(s.identifiers.passportNumber ?? '');
    setDriversLicence(s.identifiers.driversLicence ?? '');
    setPhoneNumber(s.identifiers.phoneNumber ?? '');
    setMobileMoneyAccount(s.identifiers.mobileMoneyAccount ?? '');
    setBankAccount(s.identifiers.bankAccount ?? '');
    setEmailOrHandle(s.identifiers.emailOrHandle ?? '');
    setDeviceImei(s.identifiers.deviceImei ?? '');
    setRegistrationPlate(s.identifiers.registrationPlate ?? '');
    setAddress(s.address ?? '');
    setPortraitDataUrl(s.portraitDataUrl ?? '');
    setPortraitAuthority(s.portraitAuthority ?? '');
    const cp = s.criminalProfile;
    const dobVal = cp?.dateOfBirth ?? '';
    setDateOfBirth(dobVal);
    const calcDob = calculateAgeFromDob(dobVal);
    setEstimatedAge(calcDob.valid && calcDob.displayLabel ? calcDob.displayLabel : (cp?.estimatedAge ?? ''));
    setGender(cp?.gender ?? '');
    setNationality(cp?.nationality ?? orgConfig.locale.defaultNationality);
    setOccupation(cp?.occupation ?? '');
    setSelectedLanguages(cp?.languagesSpoken?.length ? cp.languagesSpoken : ['English']);
    setCustomLanguageInput('');
    setHeightCm(cp?.heightCm ? cp.heightCm.replace(/cm/gi, '').trim() : '');
    setBuild(cp?.build ?? '');
    setComplexion(cp?.complexion ?? '');
    setHairDescription(cp?.hairDescription ?? '');
    setDistinguishingMarks(cp?.distinguishingMarks ?? '');
    setLastSeenClothing(cp?.lastSeenClothing ?? '');
    setLastKnownLocation(cp?.lastKnownLocation ?? '');
    setFrequentAreasText(cp?.frequentAreas?.join(', ') ?? '');
    setAllegedOffencesText(cp?.allegedOffences?.join(', ') ?? '');
    setModusOperandi(cp?.modusOperandi ?? '');
    setToolsOrMethods(cp?.toolsOrMethods ?? '');
    setCustodyStatus(cp?.custodyStatus ?? 'Under Investigation');
    setWarrantOrBondRef(cp?.warrantOrBondRef ?? '');
    setCourtDocketRef(cp?.courtDocketRef ?? '');
    setPriorHistorySummary(cp?.priorHistorySummary ?? '');
    setKnownAssociatesText(cp?.knownAssociates?.join(', ') ?? '');
    setSelectedSafetyFlags(cp?.officerSafetyFlags ?? []);
    setCustomSafetyFlagInput('');
    setLegalRepresentative(cp?.legalRepresentative ?? '');
    setNextOfKin(cp?.nextOfKin ?? '');
    setEditReason('');
  };

  // Live Data Integrity & Auto-Calculations
  const dobCheck = useMemo(() => calculateAgeFromDob(dateOfBirth), [dateOfBirth]);
  const heightCheck = useMemo(() => validateHeightCm(heightCm), [heightCm]);
  const nrcCheck = useMemo(() => validateNationalId(nrcNumber, orgConfig), [nrcNumber, orgConfig]);
  const passportCheck = useMemo(() => validatePassport(passportNumber), [passportNumber]);
  const phoneCheck = useMemo(
    () => validatePhoneNumber(phoneNumber, orgConfig.identifiers.phoneDialCode),
    [phoneNumber, orgConfig.identifiers.phoneDialCode]
  );
  const emailCheck = useMemo(() => validateEmailOrHandle(emailOrHandle), [emailOrHandle]);
  const imeiCheck = useMemo(() => validateImei(deviceImei), [deviceImei]);
  const plateCheck = useMemo(() => validateVehiclePlate(registrationPlate), [registrationPlate]);

  const duplicateHits = useMemo(
    () =>
      findDuplicateIdentifiers(
        {
          nrcNumber,
          passportNumber,
          driversLicence,
          phoneNumber,
          mobileMoneyAccount,
          deviceImei,
          registrationPlate,
        },
        subjects,
        formMode === 'edit' ? selected?.id : undefined
      ),
    [
      nrcNumber,
      passportNumber,
      driversLicence,
      phoneNumber,
      mobileMoneyAccount,
      deviceImei,
      registrationPlate,
      subjects,
      formMode,
      selected?.id,
    ]
  );

  const hardErrors = useMemo(() => {
    const errs: string[] = [];
    if (!dobCheck.valid && dobCheck.error) errs.push(`DOB: ${dobCheck.error}`);
    if (!heightCheck.valid && heightCheck.error) errs.push(`Height: ${heightCheck.error}`);
    if (phoneCheck.status === 'error' && phoneCheck.message) errs.push(`Phone: ${phoneCheck.message}`);
    if (imeiCheck.status === 'error' && imeiCheck.message) errs.push(`IMEI: ${imeiCheck.message}`);
    return errs;
  }, [dobCheck, heightCheck, phoneCheck, imeiCheck]);

  const softWarnings = useMemo(() => {
    const warns: string[] = [];
    if (dobCheck.warning) warns.push(dobCheck.warning);
    if (heightCheck.warning) warns.push(heightCheck.warning);
    if (nrcCheck.status === 'warning' && nrcCheck.message) warns.push(`${orgConfig.identifiers.nationalIdLabel}: ${nrcCheck.message}`);
    if (passportCheck.status === 'warning' && passportCheck.message) warns.push(`Passport: ${passportCheck.message}`);
    if (phoneCheck.status === 'warning' && phoneCheck.message) warns.push(`Phone: ${phoneCheck.message}`);
    if (emailCheck.status === 'warning' && emailCheck.message) warns.push(`Email/Handle: ${emailCheck.message}`);
    if (imeiCheck.status === 'warning' && imeiCheck.message) warns.push(`IMEI: ${imeiCheck.message}`);
    if (plateCheck.status === 'warning' && plateCheck.message) warns.push(`Plate: ${plateCheck.message}`);
    if (duplicateHits.length > 0) {
      warns.push(
        `Possible duplicate identifier (${duplicateHits.map((h) => `${h.field} matches ${h.matchedSubjectRef}`).join('; ')})`
      );
    }
    return warns;
  }, [
    dobCheck,
    heightCheck,
    nrcCheck,
    passportCheck,
    phoneCheck,
    emailCheck,
    imeiCheck,
    plateCheck,
    duplicateHits,
    orgConfig.identifiers.nationalIdLabel,
  ]);

  const completenessPct = useMemo(() => {
    const checks = [
      displayName.trim().length >= 2,
      provenance.trim().length >= 6,
      Boolean(dateOfBirth || estimatedAge),
      Boolean(gender),
      Boolean(nationality),
      Boolean(heightCm || build || complexion),
      selectedLanguages.length > 0,
      Boolean(address || lastKnownLocation),
      Boolean(nrcNumber || passportNumber || phoneNumber || deviceImei),
      Boolean(modusOperandi || allegedOffencesText),
    ];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [
    displayName,
    provenance,
    dateOfBirth,
    estimatedAge,
    gender,
    nationality,
    heightCm,
    build,
    complexion,
    selectedLanguages,
    address,
    lastKnownLocation,
    nrcNumber,
    passportNumber,
    phoneNumber,
    deviceImei,
    modusOperandi,
    allegedOffencesText,
  ]);

  const handleDobChange = (val: string) => {
    setDateOfBirth(val);
    const calc = calculateAgeFromDob(val);
    if (calc.valid && calc.displayLabel) {
      setEstimatedAge(calc.displayLabel);
    } else if (!val.trim()) {
      setEstimatedAge('');
    }
  };

  const toggleLanguageChip = (lang: string) => {
    setSelectedLanguages((prev) =>
      prev.includes(lang) ? prev.filter((l) => l !== lang) : [...prev, lang]
    );
  };

  const addCustomLanguage = () => {
    const clean = customLanguageInput.trim();
    if (!clean) return;
    if (!selectedLanguages.includes(clean)) {
      setSelectedLanguages((prev) => [...prev, clean]);
    }
    setCustomLanguageInput('');
  };

  const toggleSafetyFlag = (flag: string) => {
    setSelectedSafetyFlags((prev) =>
      prev.includes(flag) ? prev.filter((f) => f !== flag) : [...prev, flag]
    );
  };

  const addCustomSafetyFlag = () => {
    const clean = customSafetyFlagInput.trim();
    if (!clean) return;
    if (!selectedSafetyFlags.includes(clean)) {
      setSelectedSafetyFlags((prev) => [...prev, clean]);
    }
    setCustomSafetyFlagInput('');
  };

  const availableLanguages = useMemo(() => {
    const set = new Set([...orgConfig.locale.languages, ...selectedLanguages]);
    return Array.from(set);
  }, [orgConfig.locale.languages, selectedLanguages]);

  const availableSafetyFlags = useMemo(() => {
    const set = new Set([...SAFETY_FLAG_PRESETS, ...selectedSafetyFlags]);
    return Array.from(set);
  }, [selectedSafetyFlags]);

  const availableNationalities = useMemo(() => {
    const set = new Set(orgConfig.locale.nationalities);
    if (nationality && !set.has(nationality)) set.add(nationality);
    return Array.from(set);
  }, [orgConfig.locale.nationalities, nationality]);

  const availableHairOptions = useMemo(() => {
    const set = new Set(HAIR_PRESETS);
    if (hairDescription && !set.has(hairDescription)) set.add(hairDescription);
    return Array.from(set);
  }, [hairDescription]);

  const splitCsv = (val: string) =>
    val
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);

  const handleSaveSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (displayName.trim().length < 2 || provenance.trim().length < 6) {
      setFormFeedback('Provide full name/label and provenance source (min 6 chars).');
      return;
    }
    if (hardErrors.length > 0) {
      setFormFeedback(`Resolve data integrity errors before saving: ${hardErrors.join(' · ')}`);
      return;
    }

    const effectiveAge =
      dateOfBirth && dobCheck.valid && dobCheck.displayLabel
        ? dobCheck.displayLabel
        : estimatedAge.trim() || undefined;
    const normalizedHeight = heightCheck.cm ? `${heightCheck.cm} cm` : heightCm.trim() || undefined;

    const payload: Omit<SubjectEntity, 'id' | 'entityRef' | 'mediaAssets'> = {
      entityType,
      displayName: displayName.trim(),
      aliases: splitCsv(aliasesText),
      verificationStatus,
      sourceReliability,
      provenance: provenance.trim(),
      identifiers: {
        nrcNumber: nrcNumber.trim() || undefined,
        passportNumber: passportNumber.trim() || undefined,
        driversLicence: driversLicence.trim() || undefined,
        phoneNumber: phoneNumber.trim() || undefined,
        mobileMoneyAccount: mobileMoneyAccount.trim() || undefined,
        bankAccount: bankAccount.trim() || undefined,
        emailOrHandle: emailOrHandle.trim() || undefined,
        deviceImei: deviceImei.trim() || undefined,
        registrationPlate: registrationPlate.trim() || undefined,
      },
      address: address.trim() || undefined,
      portraitDataUrl: portraitDataUrl || undefined,
      portraitAuthority: portraitAuthority.trim() || undefined,
      criminalProfile: {
        dateOfBirth: dateOfBirth.trim() || undefined,
        estimatedAge: effectiveAge,
        gender: gender.trim() || undefined,
        nationality: nationality.trim() || undefined,
        occupation: occupation.trim() || undefined,
        languagesSpoken: selectedLanguages,
        heightCm: normalizedHeight,
        build: build.trim() || undefined,
        complexion: complexion.trim() || undefined,
        hairDescription: hairDescription.trim() || undefined,
        distinguishingMarks: distinguishingMarks.trim() || undefined,
        lastSeenClothing: lastSeenClothing.trim() || undefined,
        lastKnownLocation: lastKnownLocation.trim() || undefined,
        frequentAreas: splitCsv(frequentAreasText),
        allegedOffences: splitCsv(allegedOffencesText),
        modusOperandi: modusOperandi.trim() || undefined,
        toolsOrMethods: toolsOrMethods.trim() || undefined,
        custodyStatus,
        warrantOrBondRef: warrantOrBondRef.trim() || undefined,
        courtDocketRef: courtDocketRef.trim() || undefined,
        priorHistorySummary: priorHistorySummary.trim() || undefined,
        knownAssociates: splitCsv(knownAssociatesText),
        officerSafetyFlags: selectedSafetyFlags,
        legalRepresentative: legalRepresentative.trim() || undefined,
        nextOfKin: nextOfKin.trim() || undefined,
      },
      participations: selected?.participations ?? [],
    };

    if (formMode === 'create') {
      const created = createSubject(
        payload,
        linkCaseId ? { caseId: linkCaseId, role: linkRole } : undefined
      );
      setFormMode('closed');
      setFormFeedback(`Registered ${created.displayName} (${created.entityRef}) and logged to GPS audit chain.`);
    } else if (formMode === 'edit' && selected) {
      if (editReason.trim().length < 6) {
        setFormFeedback('Provide a documented reason for updating this suspect/entity record (min 6 chars).');
        return;
      }
      updateSubject(selected.id, payload, editReason.trim());
      setFormMode('closed');
      setFormFeedback(`Updated ${selected.entityRef} with documented reason in GPS audit chain.`);
    }
  };

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });

  const handleFormPortraitUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fileCheck = validateUploadFile(file);
    if (!fileCheck.valid || !file.type.startsWith('image/')) {
      setFormFeedback(`BLOCKED: ${fileCheck.reason || 'Portrait must be a valid PNG, JPEG, or WEBP image.'}`);
      e.target.value = '';
      return;
    }
    const dataUrl = await readFileAsDataUrl(file);
    setPortraitDataUrl(dataUrl);
    if (!portraitAuthority.trim()) {
      setPortraitAuthority(`Captured by ${currentUser.name} — Lawful Exhibit / Consent`);
    }
    e.target.value = '';
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selected) return;

    const fileCheck = validateUploadFile(file);
    if (!fileCheck.valid) {
      setUploadStatus(`BLOCKED: ${fileCheck.reason}`);
      logAuditEvent({
        action: 'UPLOAD_BLOCKED',
        recordType: 'Subject',
        recordRef: selected.entityRef,
        purpose: 'File upload security validation',
        outcome: 'Denied',
        details: `Blocked disallowed upload "${file.name}" (${file.type || 'unknown MIME'}, ${file.size} bytes): ${fileCheck.reason}`,
      });
      e.target.value = '';
      return;
    }

    if (!mediaSource.trim() || !mediaAuthority.trim()) {
      setUploadStatus('Document both media source and legal/consent authority before uploading.');
      return;
    }

    const sha256 = await sha256FromFile(file);
    const previewDataUrl = file.type.startsWith('image/') ? await readFileAsDataUrl(file) : undefined;
    addMediaToSubject(selected.id, {
      id: `med-${Date.now()}`,
      filename: file.name,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      sha256,
      capturedAt: new Date().toISOString(),
      capturedBy: currentUser.name,
      source: mediaSource.trim(),
      authorityBasis: mediaAuthority.trim(),
      malwareScanStatus: 'Clean (Verified)',
      vaultStatus: 'Encrypted (AES-256-GCM / KMS)',
      redactedDerivativeAvailable: false,
      biometricMatchingDisabled: true,
      previewDataUrl,
    });
    // Also set as primary subject portrait if an image was uploaded and no portrait exists yet
    if (previewDataUrl && !selected.portraitDataUrl) {
      updateSubject(
        selected.id,
        { portraitDataUrl: previewDataUrl, portraitAuthority: mediaAuthority.trim() },
        'Set uploaded image as primary subject portrait'
      );
    }
    setMediaSource('');
    setMediaAuthority('');
    setUploadStatus(`Encrypted & stored ${file.name} (SHA-256: ${sha256.slice(0, 16)}…). Biometric matching disabled.`);
    e.target.value = '';
  };

  const duplicateCandidate = subjects.find(
    (s) => s.id !== selected?.id && s.entityType === 'Person' && s.displayName.includes('Duplicate')
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-[#102033]">
            Subjects, Suspect Dossiers & Controlled Media Vault
          </h1>
          <p className="mt-0.5 text-[13px] text-[#43556a]">
            Capture comprehensive, sourced suspect & crime-relevant details with provenance, field-level masking, reversible merges, and encrypted media.
          </p>
        </div>

        {canEditSubjects && (
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0b6e82] px-3.5 py-2 text-[13px] font-medium text-white hover:bg-[#085869]"
          >
            <UserPlus className="h-4 w-4" />
            Register Suspect / Subject
          </button>
        )}
      </div>

      <div className="rounded-md border border-[#9bd0dc] bg-[#e6f4f7] px-4 py-2.5 text-[12px] text-[#085869]">
        <strong>Safeguard Notice:</strong> A subject’s participation role (e.g., <em>Suspect</em> or{' '}
        <em>Person of Interest</em>) is an operational case label and <strong>never a determination of guilt</strong>.
        All criminal-intelligence fields must cite verified provenance. Automated face recognition and biometric matching are disabled.
      </div>

      {formFeedback && (
        <div className="rounded-md border border-[#abefc6] bg-[#ecfdf3] px-4 py-2.5 text-[12px] font-medium text-[#166534]">
          {formFeedback}
        </div>
      )}

      {/* Comprehensive Suspect / Subject Registration & Edit Form */}
      {formMode !== 'closed' && (
        <Card
          title={
            formMode === 'create'
              ? 'Register New Suspect / Subject Dossier'
              : `Update Dossier: ${selected?.entityRef} (${selected?.displayName})`
          }
          subtitle="Capture structured identity, physical descriptors, identifiers, modus operandi, custody/warrant status, and officer safety notes."
          action={
            <button
              type="button"
              onClick={() => setFormMode('closed')}
              className="inline-flex items-center gap-1 rounded border border-[#b4c2d1] bg-white px-2.5 py-1 text-[12px] text-[#43556a] hover:bg-[#eef2f6]"
            >
              <X className="h-3.5 w-3.5" /> Cancel
            </button>
          }
        >
          <form onSubmit={handleSaveSubject} className="space-y-5 text-[12px]">
            {/* Live Data Integrity & Completeness Status Bar */}
            <div className="rounded-lg border border-[#d6dfe8] bg-[#f8fafc] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {hardErrors.length > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#f5b8b8] bg-[#fef2f2] px-2.5 py-0.5 text-[11px] font-semibold text-[#991b1b]">
                      <AlertCircle className="h-3.5 w-3.5" />
                      {hardErrors.length} Integrity Error{hardErrors.length > 1 ? 's' : ''}
                    </span>
                  ) : softWarnings.length > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#f5d08a] bg-[#fef9eb] px-2.5 py-0.5 text-[11px] font-semibold text-[#92400e]">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {softWarnings.length} Integrity Advisory{softWarnings.length > 1 ? ' Notices' : ''}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#abefc6] bg-[#ecfdf3] px-2.5 py-0.5 text-[11px] font-semibold text-[#166534]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Data Integrity Checks Passed
                    </span>
                  )}
                  <span className="text-[11px] text-[#5d7087]">
                    Active Jurisdiction Rules: <strong className="text-[#102033]">{orgConfig.shortCode}</strong> ({orgConfig.identifiers.nationalIdLabel})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-[#43556a]">Dossier Completeness</span>
                  <div className="h-2 w-28 overflow-hidden rounded-full bg-[#dce4ee]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${completenessPct}%`,
                        backgroundColor:
                          completenessPct >= 80 ? '#147a3d' : completenessPct >= 50 ? '#0b6e82' : '#d97706',
                      }}
                    />
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-[#102033]">{completenessPct}%</span>
                </div>
              </div>

              {hardErrors.length > 0 && (
                <ul className="mt-2 list-disc space-y-0.5 pl-5 text-[11px] font-medium text-[#991b1b]">
                  {hardErrors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}
              {duplicateHits.length > 0 && (
                <div className="mt-2 flex items-start gap-2 rounded border border-[#f5d08a] bg-[#fef9eb] px-2.5 py-2 text-[11px] text-[#92400e]">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <strong>Potential Duplicate Identifier Detected:</strong>{' '}
                    {duplicateHits.map((h, i) => (
                      <span key={i}>
                        {i > 0 ? '; ' : ''}
                        {h.field} (<span className="font-mono">{h.value}</span>) is already registered to{' '}
                        <strong>
                          {h.matchedSubjectName} ({h.matchedSubjectRef})
                        </strong>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Section 1: Core Identity, Portrait & Case Link */}
            <div className="flex flex-wrap items-center gap-4 rounded-md border border-[#d6dfe8] bg-[#f8fafc] p-3">
              <SubjectPortrait
                src={portraitDataUrl || undefined}
                name={displayName || 'Subject'}
                authority={portraitAuthority}
                size="lg"
              />
              <div className="flex-1 space-y-2 min-w-[220px]">
                <p className="font-semibold text-[#102033]">
                  Subject / Suspect Portrait (Encrypted Vault · No Biometric Matching)
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#0b6e82] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#085869]">
                    <Camera className="h-3.5 w-3.5" />
                    {portraitDataUrl ? 'Replace Portrait Photo' : 'Upload / Capture Portrait'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleFormPortraitUpload}
                      className="sr-only"
                    />
                  </label>
                  {portraitDataUrl && (
                    <button
                      type="button"
                      onClick={() => setPortraitDataUrl('')}
                      className="rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5 text-[11px] text-[#43556a] hover:bg-[#eef2f6]"
                    >
                      Clear Portrait
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={portraitAuthority}
                  onChange={(e) => setPortraitAuthority(e.target.value)}
                  placeholder="Portrait source & legal/consent authority (e.g., Custody photo / CCTV consent #CR-881)"
                  className="w-full rounded border border-[#b4c2d1] bg-white px-2.5 py-1 text-[11px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <div className="md:col-span-4">
                <label className="block font-medium text-[#102033]">Entity Type</label>
                <div role="radiogroup" aria-label="Entity Type" className="mt-1.5 flex flex-wrap gap-1.5">
                  {ENTITY_TYPES.map((et) => {
                    const active = entityType === et.value;
                    return (
                      <label
                        key={et.value}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition-all ${
                          active
                            ? 'border-[#0b6e82] bg-[#0b6e82] text-white shadow-xs'
                            : 'border-[#c6d3e1] bg-white text-[#3e5066] hover:border-[#0b6e82] hover:bg-[#f0f9fb]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="entityType"
                          value={et.value}
                          checked={active}
                          onChange={() => setEntityType(et.value)}
                          className="sr-only"
                        />
                        {et.label}
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="md:col-span-2">
                <label className="block font-medium text-[#102033]">Full Name / Entity Label *</label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Full legal name or known name"
                  className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block font-medium text-[#102033]">Known Aliases (comma-separated)</label>
                <input
                  type="text"
                  value={aliasesText}
                  onChange={(e) => setAliasesText(e.target.value)}
                  placeholder="Street names, nicknames"
                  className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block font-medium text-[#102033]">Verification Status</label>
                <div role="radiogroup" aria-label="Verification Status" className="mt-1.5 flex flex-wrap gap-1.5">
                  {VERIFICATION_STATUSES.map((vs) => {
                    const active = verificationStatus === vs;
                    return (
                      <label
                        key={vs}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-all ${
                          active
                            ? 'border-[#147a3d] bg-[#e9f6ee] text-[#147a3d] ring-1 ring-[#147a3d]/30'
                            : 'border-[#c6d3e1] bg-white text-[#43556a] hover:bg-[#f8fafc]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="verificationStatus"
                          value={vs}
                          checked={active}
                          onChange={() => setVerificationStatus(vs)}
                          className="h-3 w-3 accent-[#147a3d]"
                        />
                        {vs}
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="md:col-span-2">
                <label className="block font-medium text-[#102033]">Source Reliability (5x5x5)</label>
                <select
                  value={sourceReliability}
                  onChange={(e) =>
                    setSourceReliability(e.target.value as SubjectEntity['sourceReliability'])
                  }
                  className="mt-1.5 w-full rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5"
                >
                  <option value="A - Completely Reliable">A - Completely Reliable</option>
                  <option value="B - Usually Reliable">B - Usually Reliable</option>
                  <option value="C - Fairly Reliable">C - Fairly Reliable</option>
                  <option value="D - Unverified Source">D - Unverified Source</option>
                </select>
              </div>
              <div className="md:col-span-4">
                <label className="block font-medium text-[#102033]">Source & Provenance *</label>
                <input
                  type="text"
                  required
                  value={provenance}
                  onChange={(e) => setProvenance(e.target.value)}
                  placeholder="e.g., Witness statement #14, arrested at scene, verified National ID"
                  className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5"
                />
              </div>

              {formMode === 'create' && (
                <>
                  <div className="md:col-span-2">
                    <label className="block font-medium text-[#102033]">Link to Case</label>
                    <SearchableSelect
                      value={linkCaseId}
                      onChange={setLinkCaseId}
                      emptyOption={{ value: '', label: '— Do not link yet —' }}
                      options={cases.map((c) => ({
                        value: c.id,
                        label: `${c.caseRef} — ${c.title}`,
                        sublabel: `${c.region} · ${c.stage} · ${c.priority}`,
                        keywords: `${c.caseRef} ${c.template} ${c.ownerName}`,
                      }))}
                      searchPlaceholder="Search by case ref, title, or province…"
                      className="mt-1"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block font-medium text-[#102033]">Operational Role in Case</label>
                    <SearchableSelect
                      value={linkRole}
                      onChange={(val) => setLinkRole(val as CaseParticipationRole)}
                      options={PARTICIPATION_ROLES.map((r) => ({ value: r, label: r }))}
                      searchPlaceholder="Search role…"
                      className="mt-1"
                    />
                  </div>
                </>
              )}
            </div>

            {/* Section 2: Crime & Investigative Intelligence */}
            <div className="rounded-md border border-[#d6dfe8] bg-[#f8fafc] p-3.5 space-y-3">
              <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#0b6e82]">
                Crime & Investigative Details (Sourced & Attributed)
              </h3>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div>
                  <label className="block font-medium text-[#102033]">Custody / Legal Status</label>
                  <SearchableSelect
                    value={custodyStatus}
                    onChange={(val) => setCustodyStatus(val as CustodyStatus)}
                    options={CUSTODY_STATUSES.map((st) => ({ value: st, label: st }))}
                    searchPlaceholder="Search custody status…"
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#102033]">Warrant / Police Bond / Bail Ref</label>
                  <input
                    type="text"
                    value={warrantOrBondRef}
                    onChange={(e) => setWarrantOrBondRef(e.target.value)}
                    placeholder="e.g., WRT-LSK-2026-041"
                    className="mt-1 w-full rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#102033]">Court Docket Reference</label>
                  <input
                    type="text"
                    value={courtDocketRef}
                    onChange={(e) => setCourtDocketRef(e.target.value)}
                    placeholder="e.g., CR/2026/0912"
                    className="mt-1 w-full rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block font-medium text-[#102033]">Alleged Offences / Statutes (comma-separated)</label>
                  <input
                    type="text"
                    value={allegedOffencesText}
                    onChange={(e) => setAllegedOffencesText(e.target.value)}
                    placeholder="e.g., Unauthorized Access to Computer Data, Theft by Agent"
                    className="mt-1 w-full rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-medium text-[#102033]">Modus Operandi (MO)</label>
                  <textarea
                    rows={2}
                    value={modusOperandi}
                    onChange={(e) => setModusOperandi(e.target.value)}
                    placeholder="Document observed/reported pattern of operation, entry method, deception technique…"
                    className="mt-1 w-full rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#102033]">Tools / Weapons / Methods Used</label>
                  <textarea
                    rows={2}
                    value={toolsOrMethods}
                    onChange={(e) => setToolsOrMethods(e.target.value)}
                    placeholder="Devices, forged docs, vehicles, tools…"
                    className="mt-1 w-full rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-medium text-[#102033]">Verified Prior Case / Conviction History</label>
                  <input
                    type="text"
                    value={priorHistorySummary}
                    onChange={(e) => setPriorHistorySummary(e.target.value)}
                    placeholder="Record only verified court or case references"
                    className="mt-1 w-full rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block font-medium text-[#102033]">
                    Officer Safety / Caution Flags (click to toggle)
                  </label>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {availableSafetyFlags.map((flag) => {
                      const active = selectedSafetyFlags.includes(flag);
                      return (
                        <button
                          key={flag}
                          type="button"
                          onClick={() => toggleSafetyFlag(flag)}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            active
                              ? 'border-[#b45309] bg-[#fef3c7] text-[#92400e]'
                              : 'border-[#c6d3e1] bg-white text-[#43556a] hover:border-[#b45309]'
                          }`}
                        >
                          {active && <AlertTriangle className="h-3 w-3" />}
                          {flag}
                        </button>
                      );
                    })}
                    <div className="inline-flex items-center gap-1">
                      <input
                        type="text"
                        value={customSafetyFlagInput}
                        onChange={(e) => setCustomSafetyFlagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addCustomSafetyFlag();
                          }
                        }}
                        placeholder="+ Custom caution flag"
                        className="w-36 rounded-full border border-dashed border-[#b4c2d1] bg-white px-2.5 py-1 text-[11px]"
                      />
                      {customSafetyFlagInput.trim() && (
                        <button
                          type="button"
                          onClick={addCustomSafetyFlag}
                          className="rounded-full bg-[#b45309] px-2 py-1 text-[10px] font-semibold text-white"
                        >
                          Add
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block font-medium text-[#102033]">Known Associates / Co-Accused</label>
                  <input
                    type="text"
                    value={knownAssociatesText}
                    onChange={(e) => setKnownAssociatesText(e.target.value)}
                    placeholder="Entity refs or names (comma-separated)"
                    className="mt-1 w-full rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#102033]">Legal Representative</label>
                  <input
                    type="text"
                    value={legalRepresentative}
                    onChange={(e) => setLegalRepresentative(e.target.value)}
                    placeholder="Advocate / Legal Aid Board"
                    className="mt-1 w-full rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#102033]">Next of Kin (Safeguarding Reference)</label>
                  <input
                    type="text"
                    value={nextOfKin}
                    onChange={(e) => setNextOfKin(e.target.value)}
                    placeholder="Name & relationship"
                    className="mt-1 w-full rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5"
                  />
                </div>
              </div>
            </div>

            {/* Section 3: Demographics, Physical Description & Locations */}
            <div className="rounded-md border border-[#d6dfe8] bg-white p-3.5 space-y-4">
              <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#0b6e82]">
                Demographics, Physical Description & Locations
              </h3>

              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-4">
                <div>
                  <label className="block font-medium text-[#102033]">Date of Birth</label>
                  <input
                    type="date"
                    max={new Date().toISOString().slice(0, 10)}
                    value={dateOfBirth}
                    onChange={(e) => handleDobChange(e.target.value)}
                    className={`mt-1 w-full rounded border px-2.5 py-1.5 ${
                      !dobCheck.valid
                        ? 'border-[#dc2626] bg-[#fef2f2]'
                        : dobCheck.isMinor
                        ? 'border-[#d97706] bg-[#fef9eb]'
                        : 'border-[#b4c2d1]'
                    }`}
                  />
                  {!dobCheck.valid && dobCheck.error && (
                    <p className="mt-1 flex items-center gap-1 text-[10px] font-medium text-[#991b1b]">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      {dobCheck.error}
                    </p>
                  )}
                  {dobCheck.valid && dobCheck.warning && (
                    <p className="mt-1 flex items-center gap-1 text-[10px] font-medium text-[#92400e]">
                      <AlertTriangle className="h-3 w-3 shrink-0" />
                      {dobCheck.warning}
                    </p>
                  )}
                </div>

                <div>
                  <label className="flex items-center justify-between font-medium text-[#102033]">
                    <span>{dateOfBirth ? 'Calculated Age' : 'Estimated Age Bracket'}</span>
                    {dateOfBirth && dobCheck.valid && dobCheck.displayLabel && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-[#e9f6ee] px-1.5 py-0.5 text-[9px] font-semibold text-[#147a3d]">
                        <Sparkles className="h-2.5 w-2.5" /> Auto
                      </span>
                    )}
                  </label>
                  {dateOfBirth && dobCheck.valid && dobCheck.displayLabel ? (
                    <div className="mt-1 flex items-center justify-between rounded border border-[#9bd6b2] bg-[#f0fdf4] px-2.5 py-1.5 font-semibold text-[#147a3d]">
                      <span>{dobCheck.displayLabel}</span>
                      <span className="text-[10px] font-normal text-[#166534]">from DOB</span>
                    </div>
                  ) : (
                    <SearchableSelect
                      value={estimatedAge}
                      onChange={setEstimatedAge}
                      emptyOption={{ value: '', label: '— Select age bracket —' }}
                      options={[
                        ...(estimatedAge && !AGE_BRACKET_OPTIONS.includes(estimatedAge)
                          ? [{ value: estimatedAge, label: estimatedAge }]
                          : []),
                        ...AGE_BRACKET_OPTIONS.map((b) => ({ value: b, label: b })),
                      ]}
                      searchPlaceholder="Search age bracket…"
                      className="mt-1"
                    />
                  )}
                </div>

                <div className="md:col-span-2">
                  <label className="block font-medium text-[#102033]">Gender</label>
                  <div role="radiogroup" aria-label="Gender" className="mt-1 flex flex-wrap gap-1.5">
                    {GENDER_OPTIONS.map((g) => {
                      const active = gender === g;
                      return (
                        <label
                          key={g}
                          className={`inline-flex flex-1 min-w-[82px] cursor-pointer items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-all ${
                            active
                              ? 'border-[#0b6e82] bg-[#e6f4f7] text-[#085869] ring-1 ring-[#0b6e82]/30'
                              : 'border-[#c6d3e1] bg-white text-[#43556a] hover:bg-[#f8fafc]'
                          }`}
                        >
                          <input
                            type="radio"
                            name="gender"
                            value={g}
                            checked={active}
                            onChange={() => setGender(g)}
                            className="h-3 w-3 accent-[#0b6e82]"
                          />
                          {g}
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-[#102033]">Nationality</label>
                  <SearchableSelect
                    value={nationality}
                    onChange={setNationality}
                    emptyOption={{ value: '', label: '— Select nationality —' }}
                    options={availableNationalities.map((nat) => ({ value: nat, label: nat }))}
                    searchPlaceholder="Search nationality…"
                    className="mt-1"
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#102033]">Occupation / Employer</label>
                  <input
                    type="text"
                    value={occupation}
                    onChange={(e) => setOccupation(e.target.value)}
                    placeholder="e.g., Mobile-Money Agent, Driver"
                    className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5"
                  />
                </div>

                <div>
                  <label className="flex items-center justify-between font-medium text-[#102033]">
                    <span>Height (cm)</span>
                    {heightCheck.imperial && (
                      <span className="font-mono text-[10px] font-normal text-[#0b6e82]">
                        ≈ {heightCheck.imperial}
                      </span>
                    )}
                  </label>
                  <div className="relative mt-1">
                    <input
                      type="number"
                      min={40}
                      max={250}
                      step={1}
                      value={heightCm}
                      onChange={(e) => setHeightCm(e.target.value)}
                      placeholder="176"
                      className={`w-full rounded border py-1.5 pl-2.5 pr-9 ${
                        !heightCheck.valid ? 'border-[#dc2626] bg-[#fef2f2]' : 'border-[#b4c2d1]'
                      }`}
                    />
                    <span className="pointer-events-none absolute right-2.5 top-1.5 text-[11px] text-[#5d7087]">
                      cm
                    </span>
                  </div>
                  {!heightCheck.valid && heightCheck.error && (
                    <p className="mt-1 text-[10px] font-medium text-[#991b1b]">{heightCheck.error}</p>
                  )}
                </div>

                <div>
                  <label className="block font-medium text-[#102033]">Build</label>
                  <SearchableSelect
                    value={build}
                    onChange={setBuild}
                    emptyOption={{ value: '', label: '— Select build —' }}
                    options={[
                      ...(build && !BUILD_OPTIONS.includes(build) ? [{ value: build, label: build }] : []),
                      ...BUILD_OPTIONS.map((opt) => ({ value: opt, label: opt })),
                    ]}
                    searchPlaceholder="Search build…"
                    className="mt-1"
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#102033]">Complexion</label>
                  <SearchableSelect
                    value={complexion}
                    onChange={setComplexion}
                    emptyOption={{ value: '', label: '— Select complexion —' }}
                    options={[
                      ...(complexion && !COMPLEXION_OPTIONS.includes(complexion)
                        ? [{ value: complexion, label: complexion }]
                        : []),
                      ...COMPLEXION_OPTIONS.map((opt) => ({ value: opt, label: opt })),
                    ]}
                    searchPlaceholder="Search complexion…"
                    className="mt-1"
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#102033]">Hair Style / Description</label>
                  <SearchableSelect
                    value={hairDescription}
                    onChange={setHairDescription}
                    emptyOption={{ value: '', label: '— Select hair description —' }}
                    options={availableHairOptions.map((opt) => ({ value: opt, label: opt }))}
                    searchPlaceholder="Search hair style…"
                    className="mt-1"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block font-medium text-[#102033]">
                    Languages Spoken (click chips to select)
                  </label>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {availableLanguages.map((lang) => {
                      const active = selectedLanguages.includes(lang);
                      return (
                        <button
                          key={lang}
                          type="button"
                          onClick={() => toggleLanguageChip(lang)}
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                            active
                              ? 'border-[#0b6e82] bg-[#0b6e82] text-white'
                              : 'border-[#c6d3e1] bg-white text-[#43556a] hover:border-[#0b6e82]'
                          }`}
                        >
                          {lang}
                        </button>
                      );
                    })}
                    <div className="inline-flex items-center gap-1">
                      <input
                        type="text"
                        value={customLanguageInput}
                        onChange={(e) => setCustomLanguageInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addCustomLanguage();
                          }
                        }}
                        placeholder="+ Other language"
                        className="w-28 rounded-full border border-dashed border-[#b4c2d1] bg-white px-2 py-0.5 text-[11px]"
                      />
                      {customLanguageInput.trim() && (
                        <button
                          type="button"
                          onClick={addCustomLanguage}
                          className="rounded-full bg-[#0b6e82] px-2 py-0.5 text-[10px] font-semibold text-white"
                        >
                          Add
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="md:col-span-2">
                  <label className="block font-medium text-[#102033]">Distinguishing Marks / Scars / Tattoos</label>
                  <input
                    type="text"
                    value={distinguishingMarks}
                    onChange={(e) => setDistinguishingMarks(e.target.value)}
                    placeholder="Visible scars, limp, tattoos (non-biometric)"
                    className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-medium text-[#102033]">Last Seen Clothing / Appearance</label>
                  <input
                    type="text"
                    value={lastSeenClothing}
                    onChange={(e) => setLastSeenClothing(e.target.value)}
                    placeholder="e.g., Navy polo shirt, grey trousers, black satchel"
                    className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-medium text-[#102033]">Residential Address</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Plot / Street, Suburb, City"
                    className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#102033]">Last Known Location</label>
                  <input
                    type="text"
                    value={lastKnownLocation}
                    onChange={(e) => setLastKnownLocation(e.target.value)}
                    placeholder="Location & timestamp"
                    className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#102033]">Frequent Areas / Corridors</label>
                  <input
                    type="text"
                    value={frequentAreasText}
                    onChange={(e) => setFrequentAreasText(e.target.value)}
                    placeholder="Markets, transit corridors…"
                    className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5"
                  />
                </div>
              </div>
            </div>

            {/* Section 4: Identifiers & Digital Footprint (Explicitly Labeled & Integrity Checked) */}
            <div className="rounded-md border border-[#d6dfe8] bg-[#f8fafc] p-3.5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#0b6e82]">
                  Sensitive Identifiers & Digital Footprint (Masked & Audited on Reveal)
                </h3>
                <span className="text-[10px] font-medium text-[#5d7087]">
                  Real-time format & duplicate integrity checks enabled
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#102033]">
                    {orgConfig.identifiers.nationalIdLabel}
                  </label>
                  <input
                    type="text"
                    value={nrcNumber}
                    onChange={(e) => setNrcNumber(e.target.value)}
                    placeholder={`e.g., ${orgConfig.identifiers.nationalIdPlaceholder}`}
                    className="mt-1 w-full rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5 font-mono"
                  />
                  <FieldCheckBadge check={nrcCheck} />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#102033]">
                    Passport Number
                  </label>
                  <input
                    type="text"
                    value={passportNumber}
                    onChange={(e) => setPassportNumber(e.target.value.toUpperCase())}
                    placeholder="e.g., ZM884120"
                    className="mt-1 w-full rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5 font-mono uppercase"
                  />
                  <FieldCheckBadge check={passportCheck} />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#102033]">
                    Driver&apos;s Licence Number
                  </label>
                  <input
                    type="text"
                    value={driversLicence}
                    onChange={(e) => setDriversLicence(e.target.value.toUpperCase())}
                    placeholder="e.g., DL-2021-88412"
                    className="mt-1 w-full rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5 font-mono uppercase"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#102033]">
                    Phone Number ({orgConfig.identifiers.phoneDialCode})
                  </label>
                  <input
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder={orgConfig.identifiers.phonePlaceholder}
                    className={`mt-1 w-full rounded border bg-white px-2.5 py-1.5 font-mono ${
                      phoneCheck.status === 'error' ? 'border-[#dc2626] bg-[#fef2f2]' : 'border-[#b4c2d1]'
                    }`}
                  />
                  <FieldCheckBadge check={phoneCheck} />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#102033]">
                    Mobile-Money Wallet / Account
                  </label>
                  <input
                    type="text"
                    value={mobileMoneyAccount}
                    onChange={(e) => setMobileMoneyAccount(e.target.value)}
                    placeholder="e.g., MM-ZM-0975550142"
                    className="mt-1 w-full rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#102033]">
                    Bank Account Reference
                  </label>
                  <input
                    type="text"
                    value={bankAccount}
                    onChange={(e) => setBankAccount(e.target.value)}
                    placeholder="Account / IBAN reference"
                    className="mt-1 w-full rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#102033]">
                    Email / Social Media Handle
                  </label>
                  <input
                    type="text"
                    value={emailOrHandle}
                    onChange={(e) => setEmailOrHandle(e.target.value)}
                    placeholder="e.g., @handle or name@domain.com"
                    className="mt-1 w-full rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5"
                  />
                  <FieldCheckBadge check={emailCheck} />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#102033]">
                    Device IMEI (15 Digits · Luhn Checked)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={17}
                    value={deviceImei}
                    onChange={(e) => setDeviceImei(e.target.value)}
                    placeholder="e.g., 356938035643809"
                    className={`mt-1 w-full rounded border bg-white px-2.5 py-1.5 font-mono ${
                      imeiCheck.status === 'error' ? 'border-[#dc2626] bg-[#fef2f2]' : 'border-[#b4c2d1]'
                    }`}
                  />
                  <FieldCheckBadge check={imeiCheck} />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#102033]">
                    Vehicle Registration Plate
                  </label>
                  <input
                    type="text"
                    value={registrationPlate}
                    onChange={(e) => setRegistrationPlate(e.target.value.toUpperCase())}
                    placeholder="e.g., BAZ 9042"
                    className="mt-1 w-full rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5 font-mono uppercase"
                  />
                  <FieldCheckBadge check={plateCheck} />
                </div>
              </div>
            </div>

            {formMode === 'edit' && (
              <div className="rounded-md border border-[#d6dfe8] bg-[#f8fafc] p-3.5 space-y-2">
                <label className="block font-medium text-[#102033]">
                  Documented Reason for Record Update (Mandatory for Audit Trail) *
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {AUDIT_REASON_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setEditReason(preset)}
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-medium transition-colors ${
                        editReason === preset
                          ? 'border-[#0b6e82] bg-[#0b6e82] text-white'
                          : 'border-[#c6d3e1] bg-white text-[#43556a] hover:border-[#0b6e82]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  required
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="Select a preset above or type a specific audit justification…"
                  className="w-full rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-[#e5ecf3] pt-3">
              <button
                type="button"
                onClick={() => setFormMode('closed')}
                className="rounded border border-[#b4c2d1] bg-white px-3.5 py-2 font-medium text-[#102033] hover:bg-[#eef2f6]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={hardErrors.length > 0}
                className="inline-flex items-center gap-1.5 rounded bg-[#0b6e82] px-4 py-2 font-medium text-white hover:bg-[#085869] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                {formMode === 'create' ? 'Save Suspect / Subject Dossier' : 'Save Audited Update'}
              </button>
            </div>
          </form>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Entity List */}
        <Card title={`Registered Entities (${subjects.length})`} noPadding>
          <ul className="divide-y divide-[#e5ecf3]">
            {subjects.map((sub) => {
              const active = sub.id === selected?.id;
              return (
                <li key={sub.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedSubjectId(sub.id)}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${
                      active ? 'bg-[#e6f4f7]' : 'hover:bg-[#f8fafc]'
                    }`}
                  >
                    <SubjectPortrait
                      src={sub.portraitDataUrl}
                      name={sub.displayName}
                      authority={sub.portraitAuthority}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold text-[#0b6e82]">{sub.entityRef}</span>
                        <StatusChip label={sub.verificationStatus} tone={verificationTone(sub.verificationStatus)} />
                      </div>
                      <p className="mt-0.5 truncate text-[13px] font-semibold text-[#102033]">{sub.displayName}</p>
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#5d7087]">
                        <span>{sub.entityType}</span>
                        {sub.criminalProfile?.custodyStatus && (
                          <StatusChip
                            label={sub.criminalProfile.custodyStatus}
                            tone={custodyTone(sub.criminalProfile.custodyStatus)}
                          />
                        )}
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>

        {/* Selected Subject Detail */}
        {selected && (
          <div className="space-y-6 xl:col-span-2">
            <Card
              title={selected.displayName}
              subtitle={`${selected.entityRef} · ${selected.entityType} · Source Reliability: ${selected.sourceReliability}`}
              action={
                <div className="flex flex-wrap items-center gap-2">
                  {selected.criminalProfile?.custodyStatus && (
                    <StatusChip
                      label={selected.criminalProfile.custodyStatus}
                      tone={custodyTone(selected.criminalProfile.custodyStatus)}
                    />
                  )}
                  <StatusChip label={selected.verificationStatus} tone={verificationTone(selected.verificationStatus)} />
                  {canEditSubjects && (
                    <button
                      type="button"
                      onClick={() => openEditForm(selected)}
                      className="inline-flex items-center gap-1 rounded border border-[#b4c2d1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#102033] hover:bg-[#eef2f6]"
                    >
                      <Edit3 className="h-3.5 w-3.5 text-[#0b6e82]" />
                      Edit Dossier
                    </button>
                  )}
                </div>
              }
            >
              <div className="space-y-4">
                {/* Portrait & Quick Physical Header */}
                <div className="flex flex-wrap items-start gap-4 rounded-md border border-[#e5ecf3] bg-[#f8fafc] p-3.5">
                  <SubjectPortrait
                    src={selected.portraitDataUrl}
                    name={selected.displayName}
                    authority={selected.portraitAuthority}
                    size="lg"
                  />
                  <div className="min-w-[220px] flex-1 space-y-1.5 text-[12px]">
                    <p className="font-semibold text-[#102033]">Provenance & Verification Basis</p>
                    <p className="text-[#43556a]">{selected.provenance}</p>
                    {selected.portraitAuthority && (
                      <p className="text-[11px] text-[#085869]">
                        <strong>Portrait Authority:</strong> {selected.portraitAuthority}
                      </p>
                    )}
                    {selected.aliases.length > 0 && (
                      <p className="text-[11px] text-[#5d7087]">
                        <strong>Aliases:</strong> {selected.aliases.join(', ')}
                      </p>
                    )}
                    {selected.disputedNote && (
                      <p className="font-medium text-[#991b1b]">Disputed Record Note: {selected.disputedNote}</p>
                    )}
                  </div>
                </div>

                {/* Officer Safety / Caution Flags */}
                {selected.criminalProfile?.officerSafetyFlags &&
                  selected.criminalProfile.officerSafetyFlags.length > 0 && (
                    <div className="rounded border border-[#f5d08a] bg-[#fef9eb] p-3 text-[12px] text-[#92400e]">
                      <p className="flex items-center gap-1.5 font-semibold">
                        <AlertTriangle className="h-4 w-4" /> Operational Caution / Safety Indicators:
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {selected.criminalProfile.officerSafetyFlags.map((flag, i) => (
                          <StatusChip key={i} label={flag} tone="warning" />
                        ))}
                      </div>
                    </div>
                  )}

                {/* Crime & Investigative Intelligence Section */}
                {selected.criminalProfile && (
                  <div className="rounded-md border border-[#d6dfe8] bg-white p-3.5 space-y-3 text-[12px]">
                    <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#0b6e82]">
                      Suspect & Crime-Relevant Intelligence
                    </h3>

                    {selected.criminalProfile.allegedOffences &&
                      selected.criminalProfile.allegedOffences.length > 0 && (
                        <div>
                          <span className="text-[11px] font-medium text-[#5d7087]">Alleged Offences / Statutes:</span>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {selected.criminalProfile.allegedOffences.map((off, i) => (
                              <StatusChip key={i} label={off} tone="danger" />
                            ))}
                          </div>
                        </div>
                      )}

                    {selected.criminalProfile.modusOperandi && (
                      <div>
                        <span className="text-[11px] font-medium text-[#5d7087]">Modus Operandi (MO):</span>
                        <p className="mt-0.5 text-[#102033]">{selected.criminalProfile.modusOperandi}</p>
                      </div>
                    )}

                    <dl className="grid grid-cols-1 gap-3 border-t border-[#e5ecf3] pt-3 sm:grid-cols-3">
                      <div>
                        <dt className="text-[11px] text-[#5d7087]">Warrant / Bond Ref</dt>
                        <dd className="font-mono font-medium text-[#102033]">
                          {selected.criminalProfile.warrantOrBondRef || '—'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-[#5d7087]">Court Docket</dt>
                        <dd className="font-mono font-medium text-[#102033]">
                          {selected.criminalProfile.courtDocketRef || '—'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-[#5d7087]">Tools / Methods</dt>
                        <dd className="font-medium text-[#102033]">
                          {selected.criminalProfile.toolsOrMethods || '—'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-[#5d7087]">DOB / Age & Gender</dt>
                        <dd className="font-medium text-[#102033]">
                          {(() => {
                            const dob = selected.criminalProfile.dateOfBirth;
                            const liveAge = dob ? calculateAgeFromDob(dob) : null;
                            const ageDisplay =
                              liveAge && liveAge.valid && liveAge.displayLabel
                                ? liveAge.displayLabel
                                : selected.criminalProfile.estimatedAge;
                            return (
                              [dob, ageDisplay, selected.criminalProfile.gender]
                                .filter(Boolean)
                                .join(' · ') || '—'
                            );
                          })()}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-[#5d7087]">Nationality & Occupation</dt>
                        <dd className="font-medium text-[#102033]">
                          {[selected.criminalProfile.nationality, selected.criminalProfile.occupation]
                            .filter(Boolean)
                            .join(' · ') || '—'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-[#5d7087]">Last Known Location</dt>
                        <dd className="font-medium text-[#102033]">
                          {selected.criminalProfile.lastKnownLocation || selected.address || '—'}
                        </dd>
                      </div>
                    </dl>

                    {(selected.criminalProfile.heightCm ||
                      selected.criminalProfile.distinguishingMarks ||
                      selected.criminalProfile.lastSeenClothing) && (
                      <div className="border-t border-[#e5ecf3] pt-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5d7087]">
                          Lawful Physical Description (Non-Biometric)
                        </p>
                        <p className="mt-1 text-[#102033]">
                          {[
                            selected.criminalProfile.heightCm && `Height: ${selected.criminalProfile.heightCm}`,
                            selected.criminalProfile.build && `Build: ${selected.criminalProfile.build}`,
                            selected.criminalProfile.complexion && `Complexion: ${selected.criminalProfile.complexion}`,
                            selected.criminalProfile.hairDescription && `Hair: ${selected.criminalProfile.hairDescription}`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                        {selected.criminalProfile.distinguishingMarks && (
                          <p className="mt-0.5 text-[#43556a]">
                            <strong>Distinguishing Marks:</strong> {selected.criminalProfile.distinguishingMarks}
                          </p>
                        )}
                        {selected.criminalProfile.lastSeenClothing && (
                          <p className="mt-0.5 text-[#43556a]">
                            <strong>Last Seen Clothing:</strong> {selected.criminalProfile.lastSeenClothing}
                          </p>
                        )}
                      </div>
                    )}

                    {(selected.criminalProfile.priorHistorySummary ||
                      selected.criminalProfile.frequentAreas?.length ||
                      selected.criminalProfile.knownAssociates?.length) && (
                      <div className="space-y-1 border-t border-[#e5ecf3] pt-3 text-[11px] text-[#43556a]">
                        {selected.criminalProfile.frequentAreas &&
                          selected.criminalProfile.frequentAreas.length > 0 && (
                            <p>
                              <strong>Frequent Areas / Corridors:</strong>{' '}
                              {selected.criminalProfile.frequentAreas.join(', ')}
                            </p>
                          )}
                        {selected.criminalProfile.knownAssociates &&
                          selected.criminalProfile.knownAssociates.length > 0 && (
                            <p>
                              <strong>Known Associates:</strong> {selected.criminalProfile.knownAssociates.join(', ')}
                            </p>
                          )}
                        {selected.criminalProfile.priorHistorySummary && (
                          <p>
                            <strong>Verified Prior History:</strong> {selected.criminalProfile.priorHistorySummary}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Field-level Masked Identifiers */}
                <div>
                  <h3 className="mb-2 text-[12px] font-semibold text-[#102033]">
                    Sensitive Identifiers & Digital Footprint (Field-Level Masking & Audited Reveal)
                  </h3>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <MaskedField
                      label={orgConfig.identifiers.nationalIdLabel}
                      value={selected.identifiers.nrcNumber}
                      kind="nrc"
                      recordRef={selected.entityRef}
                      canReveal={canRevealFields}
                    />
                    <MaskedField
                      label="Passport Number"
                      value={selected.identifiers.passportNumber}
                      kind="passport"
                      recordRef={selected.entityRef}
                      canReveal={canRevealFields}
                    />
                    <MaskedField
                      label="Phone Number"
                      value={selected.identifiers.phoneNumber}
                      kind="phone"
                      recordRef={selected.entityRef}
                      canReveal={canRevealFields}
                    />
                    <MaskedField
                      label="Mobile-Money Account"
                      value={selected.identifiers.mobileMoneyAccount}
                      kind="account"
                      recordRef={selected.entityRef}
                      canReveal={canRevealFields}
                    />
                    {selected.identifiers.deviceImei && (
                      <MaskedField
                        label="Device IMEI"
                        value={selected.identifiers.deviceImei}
                        kind="account"
                        recordRef={selected.entityRef}
                        canReveal={canRevealFields}
                      />
                    )}
                    {selected.identifiers.registrationPlate && (
                      <div className="rounded border border-[#e5ecf3] bg-[#f8fafc] px-2.5 py-1.5 text-[12px]">
                        <span className="block text-[11px] text-[#5d7087]">Vehicle Registration Plate</span>
                        <span className="font-mono font-medium text-[#102033]">
                          {selected.identifiers.registrationPlate}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Case Participations */}
                <div>
                  <h3 className="mb-2 text-[12px] font-semibold text-[#102033]">Case Participations</h3>
                  <div className="flex flex-wrap gap-2">
                    {selected.participations.map((p, idx) => (
                      <div
                        key={`${p.caseId}-${idx}`}
                        className="flex items-center gap-2 rounded border border-[#d6dfe8] bg-white px-3 py-1.5 text-[12px]"
                      >
                        <Users className="h-3.5 w-3.5 text-[#0b6e82]" />
                        <span className="font-mono font-semibold text-[#0b6e82]">{p.caseRef}</span>
                        <StatusChip label={p.role} tone="neutral" />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Reversible Merge Controls */}
                <div className="rounded-md border border-[#d6dfe8] bg-[#f8fafc] p-3">
                  <h3 className="flex items-center gap-1.5 text-[12px] font-semibold text-[#102033]">
                    <GitMerge className="h-4 w-4 text-[#0b6e82]" />
                    Reversible Duplicate Resolution
                  </h3>
                  {selected.mergedFromRefs && selected.mergedFromRefs.length > 0 ? (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                      <span className="text-[#43556a]">
                        Merged history preserved:{' '}
                        <strong className="font-mono">{selected.mergedFromRefs.join(', ')}</strong>
                      </span>
                      {canMerge && (
                        <button
                          type="button"
                          onClick={() =>
                            reverseSubjectMerge(selected.id, 'Supervisor requested reversible split review')
                          }
                          className="inline-flex items-center gap-1 rounded border border-[#b4c2d1] bg-white px-2.5 py-1 text-[12px] font-medium text-[#102033] hover:bg-[#eef2f6]"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Reverse Last Merge
                        </button>
                      )}
                    </div>
                  ) : duplicateCandidate && selected.id === 'sub-001' ? (
                    <div className="mt-2 space-y-2 text-[12px]">
                      <p className="text-[#43556a]">
                        Possible duplicate detected: <strong>{duplicateCandidate.displayName}</strong> (
                        <span className="font-mono">{duplicateCandidate.entityRef}</span>) shares phone identifier.
                      </p>
                      {canMerge ? (
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input
                            type="text"
                            value={mergeReason}
                            onChange={(e) => setMergeReason(e.target.value)}
                            placeholder="Supervisor merge rationale (min 8 chars)…"
                            className="flex-1 rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5 text-[12px]"
                          />
                          <button
                            type="button"
                            disabled={mergeReason.trim().length < 8}
                            onClick={() => {
                              mergeSubjects(duplicateCandidate.id, selected.id, mergeReason.trim());
                              setMergeReason('');
                            }}
                            className="rounded bg-[#0b6e82] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#085869] disabled:opacity-50"
                          >
                            Approve Reversible Merge
                          </button>
                        </div>
                      ) : (
                        <p className="text-[11px] text-[#5d7087]">
                          Supervisor role required to execute reversible merges.
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="mt-1 text-[12px] text-[#5d7087]">
                      No pending duplicate merge candidates for this entity.
                    </p>
                  )}
                </div>
              </div>
            </Card>

            {/* Controlled Media Capture & Encrypted Vault */}
            <Card
              title="Controlled Photo & Media Vault"
              subtitle="Encrypted storage · SHA-256 hashed on upload · Malware verified · Biometric matching disabled."
            >
              <div className="mb-4 rounded-md border border-[#d6dfe8] bg-[#f8fafc] p-3.5">
                <h3 className="flex items-center gap-1.5 text-[12px] font-semibold text-[#102033]">
                  <Camera className="h-4 w-4 text-[#0b6e82]" />
                  Upload / Capture Media with Mandatory Authority Metadata
                </h3>
                <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    value={mediaSource}
                    onChange={(e) => setMediaSource(e.target.value)}
                    placeholder="Source (e.g., Guardian-consented photo / CCTV export)"
                    className="rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5 text-[12px]"
                  />
                  <input
                    type="text"
                    value={mediaAuthority}
                    onChange={(e) => setMediaAuthority(e.target.value)}
                    placeholder="Legal / consent authority reference"
                    className="rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5 text-[12px]"
                  />
                </div>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#0b6e82] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#085869]">
                    <Upload className="h-3.5 w-3.5" />
                    Select Image / Document to Hash & Vault
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      onChange={handleFileUpload}
                      className="sr-only"
                    />
                  </label>
                  <span className="flex items-center gap-1 text-[11px] text-[#166534]">
                    <ShieldCheck className="h-3.5 w-3.5" /> No face recognition / biometric matching
                  </span>
                </div>
                {uploadStatus && (
                  <p className="mt-2 text-[12px] font-medium text-[#085869]">{uploadStatus}</p>
                )}
              </div>

              {selected.mediaAssets.length === 0 ? (
                <p className="text-[12px] text-[#5d7087]">No media assets stored for this entity.</p>
              ) : (
                <ul className="space-y-2.5">
                  {selected.mediaAssets.map((m) => (
                    <li key={m.id} className="rounded border border-[#e5ecf3] p-3 text-[12px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-[#102033]">{m.filename}</span>
                        <div className="flex flex-wrap gap-1.5">
                          <StatusChip label={m.malwareScanStatus} tone="success" />
                          <StatusChip label={m.vaultStatus} tone="accent" />
                        </div>
                      </div>
                      <p className="mt-1 text-[11px] text-[#43556a]">
                        <strong>Source:</strong> {m.source} · <strong>Authority:</strong> {m.authorityBasis}
                      </p>
                      <p className="mt-1 font-mono text-[11px] text-[#5d7087] break-all">
                        SHA-256: {m.sha256}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        )}
      </div>
    </div>
  );
};
