/* ==========================================================================
   Kelantan Dhamma Volunteer Group — Shared Data & Public Portal Logic
   ========================================================================== */

import { apiGet, isLiveBackendConfigured, sanitizeSafeUrl } from './api.js';
import { openShareFormModal } from './share.js';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const SAMPLE_ACTIVITIES = [
  {
    activity_id: 'ACT-001',
    title: 'Dhamma Community Service Programme',
    description:
      'Join fellow volunteers for a morning of preparing and delivering warm vegetarian care meals and dry pantry essentials to 120 senior households across the neighbourhood. Orientation and task briefing begin promptly at 8:00 AM.',
    category: 'Community Welfare',
    poster: '/src/assets/images/activity_food_distribution_1797587643078.jpg',
    activity_date: '2027-01-10',
    start_time: '08:00',
    end_time: '13:00',
    venue: 'Harmony Community Pavilion, 18 Lotus Way',
    maps_url: 'https://maps.google.com/?q=Harmony+Community+Pavilion',
    organiser: 'Kelantan Dhamma Volunteer Group — Welfare Wing',
    pic_name: 'Mei Ling Tan',
    pic_phone: '+60 12-348 9102',
    pic_email: 'meiling@dhammavolunteer.org',
    registration_start: '2026-12-01',
    registration_deadline: '2027-01-07',
    capacity: 30,
    registered_count: 22,
    status: 'Registration Open',
    visibility: 'Published',
    featured: true,
    additional_info:
      'Please wear comfortable closed-toe shoes and bring a reusable water bottle. Aprons and food-handling gloves will be provided on site.',
  },
  {
    activity_id: 'ACT-002',
    title: 'Morning Mindfulness & Metta Sitting Retreat',
    description:
      'A half-day guided sitting and walking meditation retreat cultivating loving-kindness and calm awareness. Suitable for both newcomers and returning volunteers seeking quiet reflection before the new service quarter.',
    category: 'Mindfulness & Dhamma',
    poster: '/src/assets/images/activity_meditation_retreat_1797587640853.jpg',
    activity_date: '2027-01-17',
    start_time: '08:30',
    end_time: '12:30',
    venue: 'Timber Meditation Hall, Peace Sanctuary',
    maps_url: 'https://maps.google.com/?q=Peace+Sanctuary+Meditation+Hall',
    organiser: 'Kelantan Dhamma Volunteer Group — Practice Circle',
    pic_name: 'Kiran Nair',
    pic_phone: '+60 16-882 4019',
    pic_email: 'kiran@dhammavolunteer.org',
    registration_start: '2026-12-10',
    registration_deadline: '2027-01-14',
    capacity: 40,
    registered_count: 31,
    status: 'Registration Open',
    visibility: 'Published',
    featured: false,
    additional_info:
      'Cushions and chairs are provided. Light herbal tea and vegetarian refreshments will be served after the closing sharing.',
  },
  {
    activity_id: 'ACT-003',
    title: 'Sanctuary Courtyard & Lotus Garden Care Day',
    description:
      'Help tend the tranquil temple courtyard, repot lotus planters, sweep fallen leaves, and prepare the sanctuary grounds ahead of the Lunar Blessing gathering. A gentle, grounding morning of mindful outdoor stewardship.',
    category: 'Sanctuary Care',
    poster: '/src/assets/images/activity_temple_cleanup_1797587643202.jpg',
    activity_date: '2027-01-24',
    start_time: '07:30',
    end_time: '11:30',
    venue: 'Bodhi Courtyard & Garden Wing',
    maps_url: 'https://maps.google.com/?q=Bodhi+Courtyard+Garden',
    organiser: 'Kelantan Dhamma Volunteer Group — Sanctuary Team',
    pic_name: 'Siti Aminah Yusof',
    pic_phone: '+60 19-204 7761',
    pic_email: 'aminah@dhammavolunteer.org',
    registration_start: '2026-12-15',
    registration_deadline: '2027-01-21',
    capacity: 20,
    registered_count: 20,
    status: 'Fully Booked',
    visibility: 'Published',
    featured: false,
    additional_info:
      'Gardening gloves, bamboo brooms, and sun hats are supplied. Waitlist inquiries may contact the PIC directly.',
  },
  {
    activity_id: 'ACT-004',
    title: 'Youth & Family Lotus Lantern Workshop',
    description:
      'An intergenerational creative gathering where young volunteers and families craft folded paper lotus lanterns and practice brush calligraphy together. Completed lanterns will brighten the community hall evening programme.',
    category: 'Youth & Family',
    poster: '/src/assets/images/activity_youth_workshop_1797587643699.jpg',
    activity_date: '2027-02-07',
    start_time: '14:00',
    end_time: '17:00',
    venue: 'Cedar Craft Studio, Level 2 Community Annex',
    maps_url: 'https://maps.google.com/?q=Cedar+Craft+Studio',
    organiser: 'Kelantan Dhamma Volunteer Group — Youth Wing',
    pic_name: 'Daniel Chong',
    pic_phone: '+60 17-552 3088',
    pic_email: 'daniel@dhammavolunteer.org',
    registration_start: '2026-12-18',
    registration_deadline: '2027-02-03',
    capacity: 25,
    registered_count: 11,
    status: 'Registration Open',
    visibility: 'Published',
    featured: false,
    additional_info:
      'All craft papers, brushes, and water-soluble inks are provided. Children under 12 should be accompanied by a guardian.',
  },
  {
    activity_id: 'ACT-005',
    title: 'Winter Blanket & Care Kit Packing Drive',
    description:
      'Voluntary packing session assembling warm fleece blankets, hygiene kits, and handwritten encouragement cards for rural community clinics.',
    category: 'Community Welfare',
    poster: '/src/assets/images/hero_community_service_1797587642147.jpg',
    activity_date: '2026-11-22',
    start_time: '09:00',
    end_time: '12:30',
    venue: 'Harmony Community Pavilion, 18 Lotus Way',
    maps_url: 'https://maps.google.com/?q=Harmony+Community+Pavilion',
    organiser: 'Kelantan Dhamma Volunteer Group — Welfare Wing',
    pic_name: 'Mei Ling Tan',
    pic_phone: '+60 12-348 9102',
    pic_email: 'meiling@dhammavolunteer.org',
    registration_start: '2026-11-01',
    registration_deadline: '2026-11-19',
    capacity: 25,
    registered_count: 25,
    status: 'Completed',
    visibility: 'Published',
    featured: false,
    additional_info: 'Completed with 25 volunteers and 180 care kits delivered.',
  },
  {
    activity_id: 'ACT-006',
    title: 'First Aid & Volunteer Safety Briefing',
    description:
      'Internal coordinator and volunteer readiness workshop covering basic first aid, safe lifting, and event emergency protocols.',
    category: 'Mindfulness & Dhamma',
    poster: '/src/assets/images/activity_meditation_retreat_1797587640853.jpg',
    activity_date: '2027-02-21',
    start_time: '09:30',
    end_time: '12:30',
    venue: 'Seminar Room B, Harmony Centre',
    maps_url: 'https://maps.google.com/?q=Harmony+Centre',
    organiser: 'Kelantan Dhamma Volunteer Group — Operations',
    pic_name: 'Kiran Nair',
    pic_phone: '+60 16-882 4019',
    pic_email: 'kiran@dhammavolunteer.org',
    registration_start: '2027-01-15',
    registration_deadline: '2027-02-18',
    capacity: 30,
    registered_count: 0,
    status: 'Draft',
    visibility: 'Draft',
    featured: false,
    additional_info: 'Draft outline pending trainer confirmation.',
  },
];

const STORAGE_KEYS = {
  activities: 'dvg_mock_activities_v1',
  forms: 'dvg_mock_form_configs_v1',
  registrations: 'dvg_mock_registrations_v1',
};

export const POSTER_PRESETS = [
  {
    label: 'Community Food Distribution',
    url: '/src/assets/images/activity_food_distribution_1797587643078.jpg',
  },
  {
    label: 'Meditation & Mindfulness Hall',
    url: '/src/assets/images/activity_meditation_retreat_1797587640853.jpg',
  },
  {
    label: 'Sanctuary Courtyard & Garden',
    url: '/src/assets/images/activity_temple_cleanup_1797587643202.jpg',
  },
  {
    label: 'Youth & Family Craft Workshop',
    url: '/src/assets/images/activity_youth_workshop_1797587643699.jpg',
  },
  {
    label: 'Volunteer Care Parcel Packing',
    url: '/src/assets/images/hero_community_service_1797587642147.jpg',
  },
];

export const ACTIVITY_CATEGORIES = [
  'Community Welfare',
  'Mindfulness & Dhamma',
  'Sanctuary Care',
  'Youth & Family',
];

export const ACTIVITY_STATUSES = [
  'Draft',
  'Published',
  'Registration Open',
  'Registration Closed',
  'Fully Booked',
  'Completed',
  'Cancelled',
];

function cloneData(data) {
  return JSON.parse(JSON.stringify(data));
}

export function getActivities() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.activities);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Fallback to initial sample data
  }
  const initial = cloneData(SAMPLE_ACTIVITIES);
  saveActivities(initial);
  return initial;
}

export function saveActivities(activities) {
  try {
    window.localStorage.setItem(STORAGE_KEYS.activities, JSON.stringify(activities));
    return true;
  } catch {
    return false;
  }
}

export function getFormConfigs() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.forms);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // Fallback to initial sample data
  }
  const initial = cloneData(SAMPLE_FORM_CONFIGS);
  saveFormConfigs(initial);
  return initial;
}

export function saveFormConfigs(configs) {
  try {
    window.localStorage.setItem(STORAGE_KEYS.forms, JSON.stringify(configs));
  } catch {
    // Ignore storage quota issues
  }
}

export function getRegistrations() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.registrations);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Fallback to initial sample data
  }
  const initial = cloneData(SAMPLE_REGISTRATIONS);
  saveRegistrations(initial);
  return initial;
}

export function saveRegistrations(registrations) {
  try {
    window.localStorage.setItem(STORAGE_KEYS.registrations, JSON.stringify(registrations));
  } catch {
    // Ignore storage quota issues
  }
}

export function generateNextActivityId(activities) {
  const maxNum = activities.reduce((max, item) => {
    const match = String(item.activity_id || '').match(/ACT-(\d+)/i);
    const num = match ? Number(match[1]) : 0;
    return num > max ? num : max;
  }, 0);
  return `ACT-${String(maxNum + 1).padStart(3, '0')}`;
}

export function generateNextRegistrationId(registrations) {
  const year = new Date().getFullYear();
  const maxNum = registrations.reduce((max, item) => {
    const match = String(item.registration_id || '').match(/DVG-\d{4}-(\d+)/i);
    const num = match ? Number(match[1]) : 0;
    return num > max ? num : max;
  }, 1040);
  return `DVG-${year}-${maxNum + 1}`;
}

export function getTodayIsoDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function evaluateRegistrationAvailability(activity) {
  if (!activity) {
    return { isOpen: false, effectiveStatus: 'Unavailable', reason: 'Activity not found.' };
  }

  const remaining = Math.max(0, Number(activity.capacity || 0) - Number(activity.registered_count || 0));
  const today = getTodayIsoDate();

  if (activity.visibility !== 'Published' || activity.status === 'Draft') {
    return {
      isOpen: false,
      effectiveStatus: 'Draft',
      reason: 'This activity is not currently open to the public.',
    };
  }

  if (['Cancelled', 'Completed', 'Registration Closed'].includes(activity.status)) {
    return {
      isOpen: false,
      effectiveStatus: activity.status,
      reason: `Online registration is ${activity.status.toLowerCase()} for this programme.`,
    };
  }

  if (activity.registration_start && today < activity.registration_start) {
    return {
      isOpen: false,
      effectiveStatus: 'Published',
      reason: `Registration opens on ${formatReadableDate(activity.registration_start)}.`,
    };
  }

  if (activity.registration_deadline && today > activity.registration_deadline) {
    return {
      isOpen: false,
      effectiveStatus: 'Registration Closed',
      reason: `Registration closed on ${formatReadableDate(activity.registration_deadline)}.`,
    };
  }

  if (activity.status === 'Fully Booked' || remaining <= 0) {
    return {
      isOpen: false,
      effectiveStatus: 'Fully Booked',
      reason: 'All volunteer spots for this activity have been filled.',
    };
  }

  return {
    isOpen: true,
    effectiveStatus: activity.status === 'Published' ? 'Registration Open' : activity.status,
    reason: '',
  };
}

export function validateActivityPayload(payload) {
  const errors = {};

  if (!payload.title || payload.title.trim().length < 3) {
    errors.title = 'Please enter an activity title (at least 3 characters).';
  }
  if (!payload.description || payload.description.trim().length < 10) {
    errors.description = 'Please enter a meaningful description (at least 10 characters).';
  }
  if (!payload.category) {
    errors.category = 'Please select a category.';
  }
  if (!payload.activity_date) {
    errors.activity_date = 'Please select an activity start date.';
  }
  if (payload.activity_end_date && payload.activity_date && payload.activity_end_date < payload.activity_date) {
    errors.activity_end_date = 'End date cannot be earlier than the activity start date.';
  }
  if (!payload.start_time) {
    errors.start_time = 'Please set a start time.';
  }
  if (!payload.end_time) {
    errors.end_time = 'Please set an end time.';
  } else if (payload.start_time && payload.end_time <= payload.start_time) {
    errors.end_time = 'End time must be later than start time.';
  }
  if (!payload.venue || payload.venue.trim().length < 3) {
    errors.venue = 'Please specify the venue or location.';
  }
  if (payload.maps_url && !/^https?:\/\/.+/i.test(payload.maps_url.trim())) {
    errors.maps_url = 'Google Maps URL must start with http:// or https://.';
  }
  if (!payload.organiser || payload.organiser.trim().length < 2) {
    errors.organiser = 'Please enter the organiser name.';
  }
  if (!payload.pic_name || payload.pic_name.trim().length < 2) {
    errors.pic_name = 'Please enter the Programme PIC name.';
  }
  if (!payload.pic_phone || payload.pic_phone.replace(/\D/g, '').length < 7) {
    errors.pic_phone = 'Please enter a valid contact number.';
  }
  if (!payload.pic_email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.pic_email.trim())) {
    errors.pic_email = 'Please enter a valid PIC email address.';
  }
  if (!payload.registration_start) {
    errors.registration_start = 'Please select a registration start date.';
  }
  if (!payload.registration_deadline) {
    errors.registration_deadline = 'Please select a registration closing date.';
  } else {
    if (payload.registration_start && payload.registration_deadline < payload.registration_start) {
      errors.registration_deadline = 'Closing date cannot be earlier than the registration start date.';
    }
    const latestActivityDay =
      payload.activity_end_date && payload.activity_end_date >= (payload.activity_date || '')
        ? payload.activity_end_date
        : payload.activity_date;
    if (latestActivityDay && payload.registration_deadline > latestActivityDay) {
      errors.registration_deadline = 'Closing date cannot be after the activity ends.';
    }
  }
  const cap = Number(payload.capacity);
  if (!Number.isInteger(cap) || cap < 1 || cap > 5000) {
    errors.capacity = 'Maximum capacity must be a whole number between 1 and 5000.';
  }
  if (!payload.status) {
    errors.status = 'Please choose an activity status.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export const SAMPLE_FORM_CONFIGS = {
  'ACT-001': [
    { field_id: 'F-101', field_label: 'Full Name', field_type: 'Short Text', field_options: [], required: true, display_order: 1 },
    { field_id: 'F-102', field_label: 'Contact Number', field_type: 'Phone', field_options: [], required: true, display_order: 2 },
    { field_id: 'F-103', field_label: 'Email Address', field_type: 'Email', field_options: [], required: true, display_order: 3 },
    {
      field_id: 'F-104',
      field_label: 'Age Group',
      field_type: 'Dropdown',
      field_options: ['18 – 25 years', '26 – 40 years', '41 – 60 years', 'Above 60 years'],
      required: true,
      display_order: 4,
    },
    {
      field_id: 'F-105',
      field_label: 'Volunteer Experience',
      field_type: 'Radio Button',
      field_options: ['First-time volunteer', 'Volunteered 1–3 times', 'Regular volunteer'],
      required: true,
      display_order: 5,
    },
    {
      field_id: 'F-106',
      field_label: 'Preferred Volunteer Task',
      field_type: 'Checkbox',
      field_options: ['Meal Packing', 'Registration & Hospitality', 'Household Delivery', 'Logistics & Clean-up'],
      required: true,
      display_order: 6,
    },
    { field_id: 'F-107', field_label: 'Dietary Requirements', field_type: 'Long Text', field_options: [], required: false, display_order: 7 },
    { field_id: 'F-108', field_label: 'Emergency Contact Number', field_type: 'Phone', field_options: [], required: true, display_order: 8 },
    {
      field_id: 'F-109',
      field_label: 'I agree to follow volunteer safety guidelines and understand my details are used solely for programme coordination.',
      field_type: 'Consent',
      field_options: [],
      required: true,
      display_order: 9,
    },
  ],
  'ACT-002': [
    { field_id: 'F-201', field_label: 'Full Name', field_type: 'Short Text', field_options: [], required: true, display_order: 1 },
    { field_id: 'F-202', field_label: 'Email Address', field_type: 'Email', field_options: [], required: true, display_order: 2 },
    { field_id: 'F-203', field_label: 'Contact Number', field_type: 'Phone', field_options: [], required: true, display_order: 3 },
    {
      field_id: 'F-204',
      field_label: 'Seating Preference',
      field_type: 'Radio Button',
      field_options: ['Floor Cushion', 'Chair'],
      required: true,
      display_order: 4,
    },
    { field_id: 'F-205', field_label: 'Previous Meditation Experience', field_type: 'Long Text', field_options: [], required: false, display_order: 5 },
    {
      field_id: 'F-206',
      field_label: 'I commit to observing noble silence during meditation periods.',
      field_type: 'Consent',
      field_options: [],
      required: true,
      display_order: 6,
    },
  ],
  'ACT-004': [
    { field_id: 'F-401', field_label: 'Participant Full Name', field_type: 'Short Text', field_options: [], required: true, display_order: 1 },
    { field_id: 'F-402', field_label: 'Email Address', field_type: 'Email', field_options: [], required: true, display_order: 2 },
    { field_id: 'F-403', field_label: 'Contact Number', field_type: 'Phone', field_options: [], required: true, display_order: 3 },
    { field_id: 'F-404', field_label: 'Participant Age', field_type: 'Number', field_options: [], required: true, display_order: 4 },
    {
      field_id: 'F-405',
      field_label: 'Workshop Station Interest',
      field_type: 'Checkbox',
      field_options: ['Lotus Lantern Folding', 'Brush Calligraphy', 'Hall Decoration'],
      required: false,
      display_order: 5,
    },
    {
      field_id: 'F-406',
      field_label: 'Guardian / Participant Declaration Agreement',
      field_type: 'Consent',
      field_options: [],
      required: true,
      display_order: 6,
    },
  ],
};

export const SAMPLE_REGISTRATIONS = [
  {
    registration_id: 'DVG-2026-1041',
    activity_id: 'ACT-001',
    participant_name: 'Hui Wen Lim',
    email: 'huiwen.lim@example.org',
    phone: '+60 12-511 0842',
    registration_date: '2026-12-12',
    registration_status: 'Confirmed',
    participant_data: {
      'Full Name': 'Hui Wen Lim',
      'Contact Number': '+60 12-511 0842',
      'Email Address': 'huiwen.lim@example.org',
      'Age Group': '26 – 40 years',
      'Volunteer Experience': 'Regular volunteer',
      'Preferred Volunteer Task': ['Meal Packing', 'Registration & Hospitality'],
      'Dietary Requirements': 'Pure vegetarian, no alliums',
      'Emergency Contact Number': '+60 12-511 9910',
    },
  },
  {
    registration_id: 'DVG-2026-1042',
    activity_id: 'ACT-001',
    participant_name: 'Arvind Subramaniam',
    email: 'arvind.s@example.org',
    phone: '+60 17-904 2215',
    registration_date: '2026-12-14',
    registration_status: 'Confirmed',
    participant_data: {
      'Full Name': 'Arvind Subramaniam',
      'Contact Number': '+60 17-904 2215',
      'Email Address': 'arvind.s@example.org',
      'Age Group': '41 – 60 years',
      'Volunteer Experience': 'Volunteered 1–3 times',
      'Preferred Volunteer Task': ['Household Delivery'],
      'Dietary Requirements': 'None',
      'Emergency Contact Number': '+60 17-904 2200',
    },
  },
  {
    registration_id: 'DVG-2026-1043',
    activity_id: 'ACT-002',
    participant_name: 'Nurul Huda Rahman',
    email: 'nurul.huda@example.org',
    phone: '+60 13-620 4418',
    registration_date: '2026-12-15',
    registration_status: 'Pending',
    participant_data: {
      'Full Name': 'Nurul Huda Rahman',
      'Email Address': 'nurul.huda@example.org',
      'Contact Number': '+60 13-620 4418',
      'Seating Preference': 'Floor Cushion',
      'Previous Meditation Experience': 'Beginner — attended two evening sessions.',
    },
  },
  {
    registration_id: 'DVG-2026-1044',
    activity_id: 'ACT-003',
    participant_name: 'Jason Teoh',
    email: 'jason.teoh@example.org',
    phone: '+60 16-331 7850',
    registration_date: '2026-12-16',
    registration_status: 'Waitlisted',
    participant_data: {
      'Full Name': 'Jason Teoh',
      'Email Address': 'jason.teoh@example.org',
      'Contact Number': '+60 16-331 7850',
    },
  },
  {
    registration_id: 'DVG-2026-1045',
    activity_id: 'ACT-004',
    participant_name: 'Rachel Wong',
    email: 'rachel.wong@example.org',
    phone: '+60 11-2840 9931',
    registration_date: '2026-12-17',
    registration_status: 'Confirmed',
    participant_data: {
      'Participant Full Name': 'Rachel Wong',
      'Email Address': 'rachel.wong@example.org',
      'Contact Number': '+60 11-2840 9931',
      'Participant Age': '19',
      'Workshop Station Interest': ['Lotus Lantern Folding', 'Brush Calligraphy'],
    },
  },
];

export function formatReadableDate(isoDate) {
  if (!isoDate) return 'TBA';
  const date = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatActivityDateRange(startDate, endDate) {
  if (!endDate || endDate === startDate) {
    return formatReadableDate(startDate);
  }
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${startDate} – ${endDate}`;
  }
  if (start.getFullYear() === end.getFullYear()) {
    const startPart = start.toLocaleDateString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
    return `${startPart} – ${formatReadableDate(endDate)}`;
  }
  return `${formatReadableDate(startDate)} – ${formatReadableDate(endDate)}`;
}

export function formatTimeRange(start, end) {
  const fmt = (hhmm) => {
    if (!hhmm) return '';
    const [hStr, mStr] = hhmm.split(':');
    const h = Number(hStr);
    const suffix = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 || 12;
    return `${h12}:${mStr} ${suffix}`;
  };
  return `${fmt(start)} – ${fmt(end)}`;
}

export function getStatusClass(status) {
  switch (status) {
    case 'Registration Open':
    case 'Published':
    case 'Confirmed':
      return 'status-text--open';
    case 'Fully Booked':
    case 'Pending':
    case 'Waitlisted':
      return 'status-text--warn';
    case 'Registration Closed':
    case 'Cancelled':
      return 'status-text--closed';
    default:
      return 'status-text--neutral';
  }
}

export function showToast(message) {
  const toast = document.getElementById('app-toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('is-visible');
  window.clearTimeout(window.__dvgToastTimer);
  window.__dvgToastTimer = window.setTimeout(() => {
    toast.classList.remove('is-visible');
  }, 2800);
}

export function setupMobileNav() {
  const btn = document.getElementById('mobile-menu-btn');
  const drawer = document.getElementById('mobile-drawer');
  if (!btn || !drawer) return;

  btn.addEventListener('click', () => {
    const isOpen = drawer.classList.toggle('is-open');
    btn.setAttribute('aria-expanded', String(isOpen));
  });

  drawer.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      drawer.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
    });
  });
}

/* ==========================================================================
   Public Homepage Initialization (index.html)
   ========================================================================== */

function renderPosterImage(activity) {
  const safePoster = sanitizeSafeUrl(activity.poster, true);
  return `
    <img
      src="${escapeHtml(safePoster)}"
      alt="${escapeHtml(activity.title)}"
      referrerpolicy="no-referrer"
      onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';"
    />
    <div class="poster-fallback" style="display: none;">
      <span>${escapeHtml(activity.category)}</span>
      <strong>${escapeHtml(activity.title)}</strong>
    </div>
  `;
}

async function initPublicPortal() {
  const listEl = document.getElementById('activity-grid');
  if (!listEl) return;

  setupMobileNav();

  let publishedActivities = [];
  let activeCategory = 'All';
  let searchQuery = '';
  let statusFilter = 'All';

  const tabsContainer = document.getElementById('category-tabs');
  const searchInput = document.getElementById('public-search-input');
  const statusSelect = document.getElementById('public-status-select');

  function renderHubList() {
    const filtered = publishedActivities.filter((item) => {
      const avail = evaluateRegistrationAvailability(item);
      const matchCat = activeCategory === 'All' || item.category === activeCategory;
      const matchStatus = statusFilter === 'All' || avail.effectiveStatus === statusFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        !q ||
        String(item.title || '').toLowerCase().includes(q) ||
        String(item.venue || '').toLowerCase().includes(q) ||
        String(item.pic_name || '').toLowerCase().includes(q) ||
        String(item.category || '').toLowerCase().includes(q);
      return matchCat && matchStatus && matchSearch;
    });

    if (filtered.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <h3>No matching programmes found</h3>
          <p>Try clearing your search keyword or selecting another category.</p>
          <button type="button" class="btn btn-secondary btn-sm" id="reset-public-filters">Reset Filters</button>
        </div>
      `;
      document.getElementById('reset-public-filters')?.addEventListener('click', () => {
        activeCategory = 'All';
        searchQuery = '';
        statusFilter = 'All';
        if (searchInput) searchInput.value = '';
        if (statusSelect) statusSelect.value = 'All';
        tabsContainer?.querySelectorAll('.filter-tab').forEach((t) => {
          t.classList.toggle('is-active', t.dataset.category === 'All');
        });
        renderHubList();
      });
      return;
    }

    listEl.innerHTML = filtered
      .map((item) => {
        const avail = evaluateRegistrationAvailability(item);
        const canRegister = avail.isOpen;
        const targetUrl = `/activity.html?id=${encodeURIComponent(item.activity_id)}`;
        return `
          <article class="hub-link-card">
            <a href="${targetUrl}" class="hub-thumb" aria-label="Open ${escapeHtml(item.title)}">
              ${renderPosterImage(item)}
            </a>

            <div class="hub-card-info">
              <div class="meta-line">
                <span>${escapeHtml(item.category)}</span>
                <span class="meta-sep" aria-hidden="true">&middot;</span>
                <span class="status-text ${getStatusClass(avail.effectiveStatus)}">${escapeHtml(avail.effectiveStatus)}</span>
              </div>
              <h2 class="hub-card-title">
                <a href="${targetUrl}">${escapeHtml(item.title)}</a>
              </h2>
              <div class="hub-card-sub tabular-nums">
                ${formatActivityDateRange(item.activity_date, item.activity_end_date)} &middot; ${formatTimeRange(item.start_time, item.end_time)}
              </div>
              <div class="hub-card-sub">
                ${escapeHtml(item.venue)} &middot; <span class="tabular-nums">${Number(item.registered_count || 0)}/${Number(item.capacity || 0)} registered</span>
              </div>
            </div>

            <div class="hub-card-actions">
              <a
                href="${targetUrl}#register"
                class="btn ${canRegister ? 'btn-primary' : 'btn-secondary'} btn-sm"
              >${canRegister ? 'Open Form' : 'View Details'}</a>
              <button
                type="button"
                class="hub-copy-btn"
                data-share-activity="${escapeHtml(item.activity_id)}"
                aria-label="Share registration form link for ${escapeHtml(item.title)}"
              >Share Form</button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  async function loadPublicActivities() {
    if (!isLiveBackendConfigured()) {
      publishedActivities = getActivities().filter((a) => a.visibility === 'Published');
      renderHubList();
      return;
    }

    listEl.innerHTML = `
      <div class="empty-state">
        <p style="margin: 0;">Loading volunteer programmes...</p>
      </div>
    `;
    try {
      const res = await apiGet('publicActivities');
      publishedActivities = Array.isArray(res.activities) ? res.activities : [];
      renderHubList();
    } catch (err) {
      listEl.innerHTML = `
        <div class="empty-state">
          <h3>Unable to load programmes</h3>
          <p>${escapeHtml(err.message || 'Please check your internet connection and try again.')}</p>
          <button type="button" class="btn btn-secondary btn-sm" id="retry-public-load">Retry</button>
        </div>
      `;
      document.getElementById('retry-public-load')?.addEventListener('click', loadPublicActivities);
    }
  }

  listEl.addEventListener('click', (event) => {
    const shareBtn = event.target.closest('[data-share-activity]');
    if (!shareBtn) return;
    const id = shareBtn.dataset.shareActivity;
    const activity = publishedActivities.find((a) => a.activity_id === id);
    if (activity) {
      openShareFormModal(activity);
    }
  });

  tabsContainer?.addEventListener('click', (event) => {
    const btn = event.target.closest('.filter-tab');
    if (!btn) return;
    activeCategory = btn.dataset.category || 'All';
    tabsContainer.querySelectorAll('.filter-tab').forEach((t) => {
      t.classList.toggle('is-active', t === btn);
    });
    renderHubList();
  });

  searchInput?.addEventListener('input', (event) => {
    searchQuery = event.target.value;
    renderHubList();
  });

  statusSelect?.addEventListener('change', (event) => {
    statusFilter = event.target.value;
    renderHubList();
  });

  await loadPublicActivities();
}

document.addEventListener('DOMContentLoaded', initPublicPortal);
