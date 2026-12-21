export type BuiltInLogoId =
  | 'zps-badge'
  | 'zps-emblem'
  | 'zambia-coat-of-arms'
  | 'sovereign-shield'
  | 'intel-compass'
  | 'global-interpol'
  | 'custom';

export interface OrganizationConfig {
  id: string;
  presetName: string;
  countryName: string;
  organizationName: string;
  shortCode: string;
  platformTitle: string;
  motto: string;
  logoId: BuiltInLogoId;
  customLogoDataUrl?: string;
  theme: {
    primaryBg: string; // Header & sidebar background (e.g. #0b1f3a)
    accentColor: string; // Active nav & primary buttons (e.g. #147a3d)
    highlightColor: string; // Gold/secondary accent (e.g. #ead286)
    ribbonColors: [string, string, string, string]; // 4-segment top accent bar
  };
  locale: {
    dateLocale: string; // e.g. en-ZM, en-KE, en-ZA, en-GB
    timezoneLabel: string; // e.g. CAT, EAT, SAST, UTC
    adminDivisionLabel: string; // e.g. Province, County, State, Region
    currencyCode: string; // e.g. ZMW, KES, ZAR, USD
    defaultNationality: string;
    nationalities: string[];
    languages: string[];
    defaultMapCenter: [number, number];
    defaultMapZoom: number;
  };
  identifiers: {
    nationalIdLabel: string; // e.g. NRC Number, National ID, RSA ID
    nationalIdPlaceholder: string; // e.g. 245189/10/1
    nationalIdPattern: string; // Regex string for integrity validation
    nationalIdFormatHint: string; // Human-readable format rule
    phoneDialCode: string; // e.g. +260
    phonePlaceholder: string; // e.g. +260 97 555 0142
    casePrefix: string; // e.g. SNT-LSK
  };
  interoperability: {
    serviceBusName: string; // e.g. Government Service Bus (GSB)
    serviceBusShort: string; // e.g. GSB
    prosecutionAuthority: string; // e.g. NPA
    sandboxNoticePartners: string; // e.g. Zambia Police, SMART Zambia, ZICTA, Immigration
  };
  updatedAt: string;
  updatedBy?: string;
}
