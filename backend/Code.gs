/**
 * Kelantan Dhamma Volunteer Group — Google Apps Script Backend API (Stage 6)
 *
 * Central Google Sheets database + Drive upload helper + RBAC API.
 * Sheets used:
 *   1. Activities
 *   2. FormFields
 *   3. Registrations
 *   4. Users
 *
 * Deployment:
 *   Deploy > New deployment > Web app
 *   Execute as: Me
 *   Who has access: Anyone
 */

var SHEET_NAMES = {
  ACTIVITIES: 'Activities',
  FORM_FIELDS: 'FormFields',
  REGISTRATIONS: 'Registrations',
  USERS: 'Users',
};

var HEADERS = {
  Activities: [
    'activity_id',
    'title',
    'description',
    'category',
    'poster',
    'activity_date',
    'activity_end_date',
    'start_time',
    'end_time',
    'venue',
    'maps_url',
    'organiser',
    'pic_name',
    'pic_phone',
    'pic_email',
    'registration_start',
    'registration_deadline',
    'capacity',
    'registered_count',
    'status',
    'visibility',
    'featured',
    'additional_info',
    'created_at',
    'updated_at',
  ],
  FormFields: [
    'field_id',
    'activity_id',
    'field_label',
    'field_type',
    'field_options',
    'required',
    'display_order',
  ],
  Registrations: [
    'registration_id',
    'activity_id',
    'participant_name',
    'email',
    'phone',
    'participant_data',
    'registration_date',
    'registration_status',
  ],
  Users: [
    'user_id',
    'name',
    'email',
    'password_hash',
    'role',
    'assigned_activities',
    'account_status',
  ],
};

var ALLOWED_CATEGORIES = [
  'Community Welfare',
  'Mindfulness & Dhamma',
  'Sanctuary Care',
  'Youth & Family',
];

var ALLOWED_ACTIVITY_STATUSES = [
  'Draft',
  'Published',
  'Registration Open',
  'Registration Closed',
  'Fully Booked',
  'Completed',
  'Cancelled',
];

var ALLOWED_FIELD_TYPES = [
  'Short Text',
  'Email',
  'Phone',
  'Number',
  'Long Text',
  'Dropdown',
  'Radio Button',
  'Checkbox',
  'Date',
  'File Upload',
  'Consent',
];

var ALLOWED_REG_STATUSES = ['Confirmed', 'Pending', 'Waitlisted', 'Cancelled'];
var ACTIVE_SPOT_STATUSES = { Confirmed: true, Pending: true };
var SESSION_TTL_SECONDS = 21600; // 6 hours
var PASSWORD_ROUNDS = 1000;
var DRIVE_UPLOAD_FOLDER = 'Kelantan DVG Uploads';

/* ==========================================================================
   HTTP ENTRY POINTS
   ========================================================================== */

function doGet(e) {
  try {
    ensureDatabaseInitialized_();
    var params = (e && e.parameter) || {};
    var action = String(params.action || 'health');

    if (action === 'health') {
      var users = getAllUsers_();
      return jsonResponse_({
        ok: true,
        service: 'Kelantan Dhamma Volunteer Group API',
        hasUsers: users.length > 0,
      });
    }

    if (action === 'publicActivities') {
      var activities = getAllActivities_().filter(function (a) {
        return a.visibility === 'Published';
      });
      return jsonResponse_({
        ok: true,
        activities: activities,
      });
    }

    if (action === 'activityDetail') {
      var id = String(params.id || '').trim();
      var all = getAllActivities_();
      var target = null;
      for (var i = 0; i < all.length; i += 1) {
        if (all[i].activity_id === id && all[i].visibility === 'Published') {
          target = all[i];
          break;
        }
      }
      if (!target) {
        return jsonResponse_({ ok: false, error: 'Activity not found or not published.' });
      }
      var fields = getFormFieldsByActivity_(target.activity_id);
      return jsonResponse_({
        ok: true,
        activity: target,
        fields: fields,
      });
    }

    return jsonResponse_({ ok: false, error: 'Unknown GET action.' });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message || 'Server error.' });
  }
}

function doPost(e) {
  try {
    ensureDatabaseInitialized_();
    var body = {};
    if (e && e.postData && e.postData.contents) {
      body = JSON.parse(e.postData.contents);
    }
    var action = String(body.action || '');

    // Public Actions
    if (action === 'submitRegistration') {
      return jsonResponse_(handleSubmitRegistration_(body));
    }
    if (action === 'setupFirstAdmin') {
      return jsonResponse_(handleSetupFirstAdmin_(body));
    }
    if (action === 'login') {
      return jsonResponse_(handleLogin_(body));
    }
    if (action === 'logout') {
      return jsonResponse_(handleLogout_(body.token));
    }

    // Authenticated Admin / PIC Actions
    var sessionUser = requireAuth_(body.token);

    switch (action) {
      case 'getAdminBootstrap':
        return jsonResponse_(handleAdminBootstrap_(sessionUser));
      case 'saveActivity':
        return jsonResponse_(handleSaveActivity_(sessionUser, body.activity || {}));
      case 'duplicateActivity':
        return jsonResponse_(handleDuplicateActivity_(sessionUser, body.activity_id));
      case 'togglePublish':
        return jsonResponse_(handleTogglePublish_(sessionUser, body.activity_id));
      case 'updateActivityStatus':
        return jsonResponse_(handleUpdateActivityStatus_(sessionUser, body.activity_id, body.status));
      case 'deleteActivity':
        return jsonResponse_(handleDeleteActivity_(sessionUser, body.activity_id));
      case 'saveFormConfig':
        return jsonResponse_(handleSaveFormConfig_(sessionUser, body.activity_id, body.fields || []));
      case 'updateRegistrationStatus':
        return jsonResponse_(handleUpdateRegistrationStatus_(sessionUser, body.registration_id, body.status));
      case 'deleteRegistration':
        return jsonResponse_(handleDeleteRegistration_(sessionUser, body.registration_id));
      case 'saveUser':
        return jsonResponse_(handleSaveUser_(sessionUser, body.user || {}));
      default:
        return jsonResponse_({ ok: false, error: 'Unsupported action: ' + action });
    }
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message || 'Request failed.' });
  }
}

/* ==========================================================================
   DATABASE INITIALIZATION & SHEET HELPERS
   ========================================================================== */

function setupDatabase() {
  ensureDatabaseInitialized_();
  return 'All 4 sheets (Activities, FormFields, Registrations, Users) are ready.';
}

function getSpreadsheet_() {
  var configuredId = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (configuredId) {
    return SpreadsheetApp.openById(configuredId);
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}

function ensureDatabaseInitialized_() {
  var ss = getSpreadsheet_();
  if (!ss) {
    throw new Error('No bound Google Spreadsheet found. Open Apps Script from your Google Sheet or set SPREADSHEET_ID.');
  }
  Object.keys(HEADERS).forEach(function (sheetName) {
    var sheet = ss.getSheetByName(sheetName);
    var cols = HEADERS[sheetName];
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
    }
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, cols.length).setValues([cols]);
      sheet.getRange(1, 1, 1, cols.length).setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
  });
}

function readSheetObjects_(sheetName) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var lastRow = sheet.getLastRow();
  var cols = HEADERS[sheetName];
  var values = sheet.getRange(1, 1, lastRow, Math.max(sheet.getLastColumn(), cols.length)).getDisplayValues();
  var fileHeaders = values[0];
  var rows = [];

  for (var r = 1; r < values.length; r += 1) {
    var rowArr = values[r];
    var isEmpty = rowArr.every(function (cell) {
      return String(cell || '').trim() === '';
    });
    if (isEmpty) continue;

    var obj = { _rowIndex: r + 1 };
    for (var c = 0; c < fileHeaders.length; c += 1) {
      var key = String(fileHeaders[c] || '').trim();
      if (key) {
        obj[key] = rowArr[c] !== undefined ? rowArr[c] : '';
      }
    }
    rows.push(obj);
  }
  return rows;
}

function appendSheetRow_(sheetName, obj) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(sheetName);
  var cols = HEADERS[sheetName];
  var rowValues = cols.map(function (col) {
    var val = obj[col];
    return val === undefined || val === null ? '' : String(val);
  });
  var nextRow = sheet.getLastRow() + 1;
  var range = sheet.getRange(nextRow, 1, 1, cols.length);
  range.setNumberFormat('@');
  range.setValues([rowValues]);
}

function updateSheetRow_(sheetName, rowIndex, obj) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(sheetName);
  var cols = HEADERS[sheetName];
  var rowValues = cols.map(function (col) {
    var val = obj[col];
    return val === undefined || val === null ? '' : String(val);
  });
  var range = sheet.getRange(rowIndex, 1, 1, cols.length);
  range.setNumberFormat('@');
  range.setValues([rowValues]);
}

/* ==========================================================================
   ENTITY LOADERS & SERIALIZERS
   ========================================================================== */

function getAllActivities_() {
  return readSheetObjects_(SHEET_NAMES.ACTIVITIES).map(function (row) {
    return {
      _rowIndex: row._rowIndex,
      activity_id: String(row.activity_id || ''),
      title: String(row.title || ''),
      description: String(row.description || ''),
      category: String(row.category || ''),
      poster: String(row.poster || ''),
      activity_date: String(row.activity_date || ''),
      activity_end_date: String(row.activity_end_date || ''),
      start_time: String(row.start_time || ''),
      end_time: String(row.end_time || ''),
      venue: String(row.venue || ''),
      maps_url: String(row.maps_url || ''),
      organiser: String(row.organiser || ''),
      pic_name: String(row.pic_name || ''),
      pic_phone: String(row.pic_phone || ''),
      pic_email: String(row.pic_email || ''),
      registration_start: String(row.registration_start || ''),
      registration_deadline: String(row.registration_deadline || ''),
      capacity: Number(row.capacity || 0),
      registered_count: Number(row.registered_count || 0),
      status: String(row.status || 'Draft'),
      visibility: String(row.visibility || 'Draft'),
      featured: String(row.featured).toLowerCase() === 'true',
      additional_info: String(row.additional_info || ''),
      created_at: String(row.created_at || ''),
      updated_at: String(row.updated_at || ''),
    };
  });
}

function getAllFormFields_() {
  return readSheetObjects_(SHEET_NAMES.FORM_FIELDS).map(function (row) {
    var options = [];
    try {
      if (row.field_options) {
        var parsed = JSON.parse(row.field_options);
        if (Array.isArray(parsed)) options = parsed;
      }
    } catch (err) {
      options = String(row.field_options || '')
        .split(',')
        .map(function (s) {
          return s.trim();
        })
        .filter(Boolean);
    }
    return {
      _rowIndex: row._rowIndex,
      field_id: String(row.field_id || ''),
      activity_id: String(row.activity_id || ''),
      field_label: String(row.field_label || ''),
      field_type: String(row.field_type || 'Short Text'),
      field_options: options,
      required: String(row.required).toLowerCase() === 'true',
      display_order: Number(row.display_order || 1),
    };
  });
}

function getFormFieldsByActivity_(activityId) {
  var list = getAllFormFields_().filter(function (f) {
    return f.activity_id === activityId;
  });
  list.sort(function (a, b) {
    return a.display_order - b.display_order;
  });
  return list;
}

function getAllRegistrations_() {
  return readSheetObjects_(SHEET_NAMES.REGISTRATIONS).map(function (row) {
    var parsedData = {};
    try {
      if (row.participant_data) {
        parsedData = JSON.parse(row.participant_data);
      }
    } catch (err) {
      parsedData = {};
    }
    return {
      _rowIndex: row._rowIndex,
      registration_id: String(row.registration_id || ''),
      activity_id: String(row.activity_id || ''),
      participant_name: String(row.participant_name || ''),
      email: String(row.email || ''),
      phone: String(row.phone || ''),
      participant_data: parsedData,
      registration_date: String(row.registration_date || ''),
      registration_status: String(row.registration_status || 'Confirmed'),
    };
  });
}

function getAllUsers_() {
  return readSheetObjects_(SHEET_NAMES.USERS).map(function (row) {
    var assigned = [];
    try {
      if (row.assigned_activities) {
        var parsed = JSON.parse(row.assigned_activities);
        if (Array.isArray(parsed)) assigned = parsed;
      }
    } catch (err) {
      assigned = String(row.assigned_activities || '')
        .split(',')
        .map(function (s) {
          return s.trim();
        })
        .filter(Boolean);
    }
    return {
      _rowIndex: row._rowIndex,
      user_id: String(row.user_id || ''),
      name: String(row.name || ''),
      email: String(row.email || '').trim().toLowerCase(),
      password_hash: String(row.password_hash || ''),
      role: String(row.role || 'Activity PIC'),
      assigned_activities: assigned,
      account_status: String(row.account_status || 'Active'),
    };
  });
}

function sanitizeUserForClient_(u) {
  return {
    user_id: u.user_id,
    name: u.name,
    email: u.email,
    role: u.role,
    assignedActivities: u.role === 'Super Admin' ? null : u.assigned_activities,
    account_status: u.account_status,
  };
}

/* ==========================================================================
   AUTHENTICATION, PASSWORD HASHING & RBAC
   ========================================================================== */

function toHex_(bytes) {
  return bytes
    .map(function (b) {
      var v = (b < 0 ? b + 256 : b).toString(16);
      return v.length === 1 ? '0' + v : v;
    })
    .join('');
}

function sha256Hex_(input) {
  return toHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(input), Utilities.Charset.UTF_8));
}

function hashPassword_(password, existingSalt) {
  var salt = existingSalt || Utilities.getUuid().replace(/-/g, '');
  var current = salt + ':' + String(password);
  for (var i = 0; i < PASSWORD_ROUNDS; i += 1) {
    current = toHex_(
      Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, current + ':' + salt, Utilities.Charset.UTF_8),
    );
  }
  return 'v1$' + salt + '$' + current;
}

function constantTimeEquals_(a, b) {
  var strA = String(a || '');
  var strB = String(b || '');
  if (strA.length !== strB.length) return false;
  var diff = 0;
  for (var i = 0; i < strA.length; i += 1) {
    diff |= strA.charCodeAt(i) ^ strB.charCodeAt(i);
  }
  return diff === 0;
}

function verifyPassword_(password, storedHash) {
  var parts = String(storedHash || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'v1') return false;
  var recomputed = hashPassword_(password, parts[1]);
  return constantTimeEquals_(recomputed, storedHash);
}

function createSession_(user) {
  var rawToken = Utilities.getUuid() + Utilities.getUuid();
  var tokenKey = 'dvg_sess_' + sha256Hex_(rawToken);
  var payload = JSON.stringify({
    user_id: user.user_id,
    email: user.email,
    issued_at: Date.now(),
  });
  CacheService.getScriptCache().put(tokenKey, payload, SESSION_TTL_SECONDS);
  return rawToken;
}

function requireAuth_(token) {
  var cleanToken = String(token || '').trim();
  if (!cleanToken) {
    throw new Error('Authentication required. Please sign in.');
  }
  var tokenKey = 'dvg_sess_' + sha256Hex_(cleanToken);
  var cached = CacheService.getScriptCache().get(tokenKey);
  if (!cached) {
    throw new Error('Session expired or invalid. Please sign in again.');
  }
  var parsed = JSON.parse(cached);
  var users = getAllUsers_();
  var found = null;
  for (var i = 0; i < users.length; i += 1) {
    if (users[i].user_id === parsed.user_id) {
      found = users[i];
      break;
    }
  }
  if (!found || found.account_status !== 'Active') {
    throw new Error('User account is inactive or no longer exists.');
  }
  return found;
}

function assertCanAccessActivity_(user, activityId) {
  if (user.role === 'Super Admin') return;
  if (user.assigned_activities.indexOf(activityId) === -1) {
    throw new Error('Access denied: you are not assigned to activity ' + activityId + '.');
  }
}

function handleSetupFirstAdmin_(body) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var existing = getAllUsers_();
    if (existing.length > 0) {
      return { ok: false, error: 'An administrator account already exists. Please sign in.' };
    }

    var name = String(body.name || '').trim();
    var email = String(body.email || '').trim().toLowerCase();
    var password = String(body.password || '');

    if (name.length < 2) return { ok: false, error: 'Please enter your full name.' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'Please enter a valid email address.' };
    if (password.length < 8) return { ok: false, error: 'Password must be at least 8 characters long.' };

    var userObj = {
      user_id: 'USR-001',
      name: name,
      email: email,
      password_hash: hashPassword_(password),
      role: 'Super Admin',
      assigned_activities: '[]',
      account_status: 'Active',
    };
    appendSheetRow_(SHEET_NAMES.USERS, userObj);

    var created = {
      user_id: userObj.user_id,
      name: userObj.name,
      email: userObj.email,
      role: userObj.role,
      assigned_activities: [],
      account_status: 'Active',
    };
    var token = createSession_(created);
    return { ok: true, token: token, user: sanitizeUserForClient_(created) };
  } finally {
    lock.releaseLock();
  }
}

function handleLogin_(body) {
  var email = String(body.email || '').trim().toLowerCase();
  var password = String(body.password || '');
  if (!email || !password) {
    return { ok: false, error: 'Email and password are required.' };
  }

  var users = getAllUsers_();
  var matched = null;
  for (var i = 0; i < users.length; i += 1) {
    if (users[i].email === email) {
      matched = users[i];
      break;
    }
  }

  if (!matched || !verifyPassword_(password, matched.password_hash)) {
    return { ok: false, error: 'Invalid email address or password.' };
  }
  if (matched.account_status !== 'Active') {
    return { ok: false, error: 'This account has been suspended. Contact a Super Admin.' };
  }

  var token = createSession_(matched);
  return {
    ok: true,
    token: token,
    user: sanitizeUserForClient_(matched),
  };
}

function handleLogout_(token) {
  var clean = String(token || '').trim();
  if (clean) {
    CacheService.getScriptCache().remove('dvg_sess_' + sha256Hex_(clean));
  }
  return { ok: true };
}

/* ==========================================================================
   ADMIN WORKSPACE HANDLERS (SERVER-SIDE RBAC ENFORCED)
   ========================================================================== */

function handleAdminBootstrap_(user) {
  var allActivities = getAllActivities_();
  var scopedActivities =
    user.role === 'Super Admin'
      ? allActivities
      : allActivities.filter(function (a) {
          return user.assigned_activities.indexOf(a.activity_id) !== -1;
        });

  var allowedMap = {};
  scopedActivities.forEach(function (a) {
    allowedMap[a.activity_id] = true;
  });

  var allFields = getAllFormFields_();
  var formConfigs = {};
  allFields.forEach(function (f) {
    if (allowedMap[f.activity_id]) {
      if (!formConfigs[f.activity_id]) formConfigs[f.activity_id] = [];
      formConfigs[f.activity_id].push({
        field_id: f.field_id,
        field_label: f.field_label,
        field_type: f.field_type,
        field_options: f.field_options,
        required: f.required,
        display_order: f.display_order,
      });
    }
  });
  Object.keys(formConfigs).forEach(function (actId) {
    formConfigs[actId].sort(function (a, b) {
      return a.display_order - b.display_order;
    });
  });

  var scopedRegistrations = getAllRegistrations_().filter(function (r) {
    return Boolean(allowedMap[r.activity_id]);
  });

  var usersList =
    user.role === 'Super Admin'
      ? getAllUsers_().map(function (u) {
          return {
            user_id: u.user_id,
            name: u.name,
            email: u.email,
            role: u.role,
            assigned_activities: u.assigned_activities,
            account_status: u.account_status,
          };
        })
      : [];

  return {
    ok: true,
    user: sanitizeUserForClient_(user),
    activities: scopedActivities,
    formConfigs: formConfigs,
    registrations: scopedRegistrations,
    users: usersList,
  };
}

function validateActivityServer_(payload) {
  if (!payload.title || String(payload.title).trim().length < 3) return 'Activity title is required.';
  if (!payload.description || String(payload.description).trim().length < 10) return 'Activity description must be at least 10 characters.';
  if (ALLOWED_CATEGORIES.indexOf(payload.category) === -1) return 'Invalid activity category.';
  if (ALLOWED_ACTIVITY_STATUSES.indexOf(payload.status) === -1) return 'Invalid activity status.';
  if (!payload.activity_date) return 'Activity start date is required.';
  if (payload.activity_end_date && payload.activity_end_date < payload.activity_date) {
    return 'Activity end date cannot be earlier than start date.';
  }
  if (!payload.start_time || !payload.end_time || payload.end_time <= payload.start_time) {
    return 'End time must be later than start time.';
  }
  if (!payload.venue || String(payload.venue).trim().length < 3) return 'Venue is required.';
  if (payload.maps_url && !/^https?:\/\/.+/i.test(String(payload.maps_url).trim())) {
    return 'Google Maps URL must start with http:// or https://.';
  }
  if (!payload.organiser || String(payload.organiser).trim().length < 2) return 'Organiser is required.';
  if (!payload.pic_name || String(payload.pic_name).trim().length < 2) return 'PIC name is required.';
  if (!payload.pic_email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(payload.pic_email).trim())) {
    return 'Valid PIC email is required.';
  }
  var cap = Number(payload.capacity);
  if (!Number.isInteger(cap) || cap < 1 || cap > 5000) return 'Capacity must be between 1 and 5000.';
  return '';
}

function handleSaveActivity_(user, input) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var err = validateActivityServer_(input);
    if (err) return { ok: false, error: err };

    var posterVal = String(input.poster || '').trim();
    if (posterVal.indexOf('data:image/') === 0) {
      posterVal = saveDataUrlToDrive_(posterVal, 'poster_' + (input.activity_id || 'new'), true);
    }

    var all = getAllActivities_();
    var nowIso = new Date().toISOString();
    var isEdit = Boolean(input.activity_id);

    if (isEdit) {
      assertCanAccessActivity_(user, input.activity_id);
      var existing = null;
      for (var i = 0; i < all.length; i += 1) {
        if (all[i].activity_id === input.activity_id) {
          existing = all[i];
          break;
        }
      }
      if (!existing) return { ok: false, error: 'Activity not found.' };

      var updated = {
        activity_id: existing.activity_id,
        title: String(input.title).trim(),
        description: String(input.description).trim(),
        category: input.category,
        poster: posterVal || existing.poster,
        activity_date: input.activity_date,
        activity_end_date: input.activity_end_date || '',
        start_time: input.start_time,
        end_time: input.end_time,
        venue: String(input.venue).trim(),
        maps_url: String(input.maps_url || '').trim(),
        organiser: String(input.organiser).trim(),
        pic_name: String(input.pic_name).trim(),
        pic_phone: String(input.pic_phone).trim(),
        pic_email: String(input.pic_email).trim(),
        registration_start: input.registration_start,
        registration_deadline: input.registration_deadline,
        capacity: Number(input.capacity),
        registered_count: existing.registered_count,
        status: input.status,
        visibility: input.visibility === 'Published' ? 'Published' : 'Draft',
        featured: Boolean(existing.featured),
        additional_info: String(input.additional_info || '').trim(),
        created_at: existing.created_at || nowIso,
        updated_at: nowIso,
      };
      updateSheetRow_(SHEET_NAMES.ACTIVITIES, existing._rowIndex, updated);
      return { ok: true, activity: updated };
    }

    // Create new activity
    var maxNum = all.reduce(function (max, item) {
      var m = String(item.activity_id || '').match(/ACT-(\d+)/i);
      var n = m ? Number(m[1]) : 0;
      return n > max ? n : max;
    }, 0);
    var newId = 'ACT-' + ('000' + (maxNum + 1)).slice(-3);

    var created = {
      activity_id: newId,
      title: String(input.title).trim(),
      description: String(input.description).trim(),
      category: input.category,
      poster: posterVal,
      activity_date: input.activity_date,
      activity_end_date: input.activity_end_date || '',
      start_time: input.start_time,
      end_time: input.end_time,
      venue: String(input.venue).trim(),
      maps_url: String(input.maps_url || '').trim(),
      organiser: String(input.organiser).trim(),
      pic_name: String(input.pic_name).trim(),
      pic_phone: String(input.pic_phone).trim(),
      pic_email: String(input.pic_email).trim(),
      registration_start: input.registration_start,
      registration_deadline: input.registration_deadline,
      capacity: Number(input.capacity),
      registered_count: 0,
      status: input.status,
      visibility: input.visibility === 'Published' ? 'Published' : 'Draft',
      featured: false,
      additional_info: String(input.additional_info || '').trim(),
      created_at: nowIso,
      updated_at: nowIso,
    };
    appendSheetRow_(SHEET_NAMES.ACTIVITIES, created);

    // Seed default 4-field template
    var defaultFields = [
      { field_id: 'F-' + newId.replace('ACT-', '') + '1', field_label: 'Full Name', field_type: 'Short Text', field_options: [], required: true, display_order: 1 },
      { field_id: 'F-' + newId.replace('ACT-', '') + '2', field_label: 'Contact Number', field_type: 'Phone', field_options: [], required: true, display_order: 2 },
      { field_id: 'F-' + newId.replace('ACT-', '') + '3', field_label: 'Email Address', field_type: 'Email', field_options: [], required: true, display_order: 3 },
      { field_id: 'F-' + newId.replace('ACT-', '') + '4', field_label: 'I confirm my availability and agree to volunteer safety & conduct guidelines.', field_type: 'Consent', field_options: [], required: true, display_order: 4 },
    ];
    replaceFormFieldsForActivity_(newId, defaultFields);

    // If created by an Activity PIC, grant access automatically
    if (user.role !== 'Super Admin') {
      var updatedAssigned = user.assigned_activities.concat([newId]);
      user.assigned_activities = updatedAssigned;
      updateSheetRow_(SHEET_NAMES.USERS, user._rowIndex, {
        user_id: user.user_id,
        name: user.name,
        email: user.email,
        password_hash: user.password_hash,
        role: user.role,
        assigned_activities: JSON.stringify(updatedAssigned),
        account_status: user.account_status,
      });
    }

    return { ok: true, activity: created, fields: defaultFields };
  } finally {
    lock.releaseLock();
  }
}

function handleDuplicateActivity_(user, sourceId) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    assertCanAccessActivity_(user, sourceId);
    var all = getAllActivities_();
    var source = null;
    for (var i = 0; i < all.length; i += 1) {
      if (all[i].activity_id === sourceId) {
        source = all[i];
        break;
      }
    }
    if (!source) return { ok: false, error: 'Source activity not found.' };

    var maxNum = all.reduce(function (max, item) {
      var m = String(item.activity_id || '').match(/ACT-(\d+)/i);
      var n = m ? Number(m[1]) : 0;
      return n > max ? n : max;
    }, 0);
    var copyId = 'ACT-' + ('000' + (maxNum + 1)).slice(-3);
    var nowIso = new Date().toISOString();

    var copy = {
      activity_id: copyId,
      title: source.title + ' (Copy)',
      description: source.description,
      category: source.category,
      poster: source.poster,
      activity_date: source.activity_date,
      activity_end_date: source.activity_end_date || '',
      start_time: source.start_time,
      end_time: source.end_time,
      venue: source.venue,
      maps_url: source.maps_url,
      organiser: source.organiser,
      pic_name: source.pic_name,
      pic_phone: source.pic_phone,
      pic_email: source.pic_email,
      registration_start: source.registration_start,
      registration_deadline: source.registration_deadline,
      capacity: source.capacity,
      registered_count: 0,
      status: 'Draft',
      visibility: 'Draft',
      featured: false,
      additional_info: source.additional_info,
      created_at: nowIso,
      updated_at: nowIso,
    };
    appendSheetRow_(SHEET_NAMES.ACTIVITIES, copy);

    var sourceFields = getFormFieldsByActivity_(sourceId).map(function (f, idx) {
      return {
        field_id: 'F-' + copyId.replace('ACT-', '') + (idx + 1),
        field_label: f.field_label,
        field_type: f.field_type,
        field_options: f.field_options,
        required: f.required,
        display_order: idx + 1,
      };
    });
    replaceFormFieldsForActivity_(copyId, sourceFields);

    if (user.role !== 'Super Admin') {
      var updatedAssigned = user.assigned_activities.concat([copyId]);
      updateSheetRow_(SHEET_NAMES.USERS, user._rowIndex, {
        user_id: user.user_id,
        name: user.name,
        email: user.email,
        password_hash: user.password_hash,
        role: user.role,
        assigned_activities: JSON.stringify(updatedAssigned),
        account_status: user.account_status,
      });
    }

    return { ok: true, activity: copy, fields: sourceFields };
  } finally {
    lock.releaseLock();
  }
}

function handleTogglePublish_(user, activityId) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    assertCanAccessActivity_(user, activityId);
    var all = getAllActivities_();
    var act = null;
    for (var i = 0; i < all.length; i += 1) {
      if (all[i].activity_id === activityId) {
        act = all[i];
        break;
      }
    }
    if (!act) return { ok: false, error: 'Activity not found.' };

    var willPublish = act.visibility !== 'Published';
    act.visibility = willPublish ? 'Published' : 'Draft';
    if (willPublish && act.status === 'Draft') {
      act.status = 'Registration Open';
    } else if (!willPublish && act.status === 'Registration Open') {
      act.status = 'Draft';
    }
    act.updated_at = new Date().toISOString();
    updateSheetRow_(SHEET_NAMES.ACTIVITIES, act._rowIndex, act);
    return { ok: true, activity: act };
  } finally {
    lock.releaseLock();
  }
}

function handleUpdateActivityStatus_(user, activityId, nextStatus) {
  if (ALLOWED_ACTIVITY_STATUSES.indexOf(nextStatus) === -1) {
    return { ok: false, error: 'Invalid activity status.' };
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    assertCanAccessActivity_(user, activityId);
    var all = getAllActivities_();
    var act = null;
    for (var i = 0; i < all.length; i += 1) {
      if (all[i].activity_id === activityId) {
        act = all[i];
        break;
      }
    }
    if (!act) return { ok: false, error: 'Activity not found.' };

    act.status = nextStatus;
    if (nextStatus === 'Draft') act.visibility = 'Draft';
    act.updated_at = new Date().toISOString();
    updateSheetRow_(SHEET_NAMES.ACTIVITIES, act._rowIndex, act);
    return { ok: true, activity: act };
  } finally {
    lock.releaseLock();
  }
}

function handleDeleteActivity_(user, activityId) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    assertCanAccessActivity_(user, activityId);
    var ss = getSpreadsheet_();
    var actSheet = ss.getSheetByName(SHEET_NAMES.ACTIVITIES);
    var all = getAllActivities_();
    for (var i = all.length - 1; i >= 0; i -= 1) {
      if (all[i].activity_id === activityId) {
        actSheet.deleteRow(all[i]._rowIndex);
      }
    }
    replaceFormFieldsForActivity_(activityId, []);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function replaceFormFieldsForActivity_(activityId, fields) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(SHEET_NAMES.FORM_FIELDS);
  var existing = getAllFormFields_();
  for (var i = existing.length - 1; i >= 0; i -= 1) {
    if (existing[i].activity_id === activityId) {
      sheet.deleteRow(existing[i]._rowIndex);
    }
  }
  fields.forEach(function (f, idx) {
    if (ALLOWED_FIELD_TYPES.indexOf(f.field_type) === -1) return;
    appendSheetRow_(SHEET_NAMES.FORM_FIELDS, {
      field_id: String(f.field_id || 'F-' + Date.now() + idx),
      activity_id: activityId,
      field_label: String(f.field_label || '').trim(),
      field_type: f.field_type,
      field_options: JSON.stringify(Array.isArray(f.field_options) ? f.field_options : []),
      required: Boolean(f.required) ? 'true' : 'false',
      display_order: idx + 1,
    });
  });
}

function handleSaveFormConfig_(user, activityId, fields) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    assertCanAccessActivity_(user, activityId);
    if (!Array.isArray(fields) || fields.length === 0) {
      return { ok: false, error: 'At least one field is required in a form configuration.' };
    }
    replaceFormFieldsForActivity_(activityId, fields);
    return { ok: true, fields: getFormFieldsByActivity_(activityId) };
  } finally {
    lock.releaseLock();
  }
}

/* ==========================================================================
   PUBLIC REGISTRATION & PARTICIPANT MANAGEMENT
   ========================================================================== */

function handleSubmitRegistration_(body) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var activityId = String(body.activity_id || '').trim();
    var submittedData = body.participant_data || {};
    var uploadedFiles = body.uploaded_files || {};

    var activities = getAllActivities_();
    var act = null;
    for (var i = 0; i < activities.length; i += 1) {
      if (activities[i].activity_id === activityId) {
        act = activities[i];
        break;
      }
    }
    if (!act || act.visibility !== 'Published') {
      return { ok: false, error: 'This activity is not currently open for registration.' };
    }
    if (['Cancelled', 'Completed', 'Registration Closed', 'Draft'].indexOf(act.status) !== -1) {
      return { ok: false, error: 'Online registration is ' + act.status.toLowerCase() + ' for this programme.' };
    }

    var todayIso = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Kuala_Lumpur', 'yyyy-MM-dd');
    if (act.registration_start && todayIso < act.registration_start) {
      return { ok: false, error: 'Registration has not opened yet.' };
    }
    if (act.registration_deadline && todayIso > act.registration_deadline) {
      return { ok: false, error: 'Registration closing date has passed.' };
    }
    if (act.status === 'Fully Booked' || act.registered_count >= act.capacity) {
      return { ok: false, error: 'All volunteer spots for this activity have been filled.' };
    }

    var fields = getFormFieldsByActivity_(act.activity_id);
    var cleanedData = {};
    var participantName = '';
    var participantEmail = '';
    var participantPhone = '';

    for (var j = 0; j < fields.length; j += 1) {
      var f = fields[j];
      var rawVal = submittedData[f.field_label];

      if (f.field_type === 'File Upload') {
        var fileObj = uploadedFiles[f.field_id];
        if (fileObj && fileObj.dataUrl) {
          var savedFileUrl = saveDataUrlToDrive_(fileObj.dataUrl, act.activity_id + '_' + (fileObj.name || 'document'), false);
          cleanedData[f.field_label] = savedFileUrl;
        } else {
          var nameOnly = String(rawVal || '').trim();
          if (f.required && !nameOnly) {
            return { ok: false, error: 'Required file missing for "' + f.field_label + '".' };
          }
          cleanedData[f.field_label] = nameOnly;
        }
        continue;
      }

      if (f.field_type === 'Checkbox') {
        var arr = Array.isArray(rawVal) ? rawVal.map(String) : [];
        if (f.required && arr.length === 0) {
          return { ok: false, error: 'Please complete "' + f.field_label + '".' };
        }
        cleanedData[f.field_label] = arr;
        continue;
      }

      if (f.field_type === 'Consent') {
        var agreed = String(rawVal || '') === 'Agreed';
        if (f.required && !agreed) {
          return { ok: false, error: 'Consent agreement is required.' };
        }
        cleanedData[f.field_label] = agreed ? 'Agreed' : 'Not Agreed';
        continue;
      }

      var strVal = String(rawVal || '').trim();
      if (f.required && !strVal) {
        return { ok: false, error: 'Please complete "' + f.field_label + '".' };
      }
      if (strVal && f.field_type === 'Email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(strVal)) {
        return { ok: false, error: 'Please provide a valid email address.' };
      }
      if (strVal && f.field_type === 'Phone' && strVal.replace(/\D/g, '').length < 7) {
        return { ok: false, error: 'Please provide a valid phone number.' };
      }
      cleanedData[f.field_label] = strVal;

      var lower = f.field_label.toLowerCase();
      if (!participantName && lower.indexOf('name') !== -1 && strVal) participantName = strVal;
      if (!participantEmail && (f.field_type === 'Email' || lower.indexOf('email') !== -1) && strVal) participantEmail = strVal;
      if (!participantPhone && (f.field_type === 'Phone' || lower.indexOf('phone') !== -1 || lower.indexOf('contact') !== -1) && lower.indexOf('emergency') === -1 && strVal) {
        participantPhone = strVal;
      }
    }

    var regs = getAllRegistrations_();
    var normEmail = participantEmail.trim().toLowerCase();
    if (normEmail) {
      for (var k = 0; k < regs.length; k += 1) {
        if (
          regs[k].activity_id === act.activity_id &&
          regs[k].registration_status !== 'Cancelled' &&
          regs[k].email.trim().toLowerCase() === normEmail
        ) {
          return {
            ok: false,
            error:
              'Duplicate registration: ' +
              participantEmail +
              ' is already registered (' +
              regs[k].registration_id +
              ' — ' +
              regs[k].registration_status +
              ').',
          };
        }
      }
    }

    var year = todayIso.slice(0, 4);
    var maxRegNum = regs.reduce(function (max, item) {
      var m = String(item.registration_id || '').match(/DVG-\d{4}-(\d+)/i);
      var n = m ? Number(m[1]) : 0;
      return n > max ? n : max;
    }, 1040);
    var refNo = 'DVG-' + year + '-' + (maxRegNum + 1);

    var newReg = {
      registration_id: refNo,
      activity_id: act.activity_id,
      participant_name: participantName || 'Volunteer',
      email: participantEmail,
      phone: participantPhone || 'Not provided',
      participant_data: JSON.stringify(cleanedData),
      registration_date: todayIso,
      registration_status: 'Confirmed',
    };
    appendSheetRow_(SHEET_NAMES.REGISTRATIONS, newReg);

    act.registered_count = Number(act.registered_count || 0) + 1;
    if (act.registered_count >= act.capacity) {
      act.status = 'Fully Booked';
    }
    act.updated_at = new Date().toISOString();
    updateSheetRow_(SHEET_NAMES.ACTIVITIES, act._rowIndex, act);

    return {
      ok: true,
      registration: {
        registration_id: newReg.registration_id,
        activity_id: newReg.activity_id,
        participant_name: newReg.participant_name,
        email: newReg.email,
        phone: newReg.phone,
        registration_date: newReg.registration_date,
        registration_status: newReg.registration_status,
        participant_data: cleanedData,
      },
      activity: act,
    };
  } finally {
    lock.releaseLock();
  }
}

function handleUpdateRegistrationStatus_(user, regId, nextStatus) {
  if (ALLOWED_REG_STATUSES.indexOf(nextStatus) === -1) {
    return { ok: false, error: 'Invalid registration status.' };
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var regs = getAllRegistrations_();
    var reg = null;
    for (var i = 0; i < regs.length; i += 1) {
      if (regs[i].registration_id === regId) {
        reg = regs[i];
        break;
      }
    }
    if (!reg) return { ok: false, error: 'Registration record not found.' };

    assertCanAccessActivity_(user, reg.activity_id);

    var prevStatus = reg.registration_status;
    reg.registration_status = nextStatus;
    updateSheetRow_(SHEET_NAMES.REGISTRATIONS, reg._rowIndex, {
      registration_id: reg.registration_id,
      activity_id: reg.activity_id,
      participant_name: reg.participant_name,
      email: reg.email,
      phone: reg.phone,
      participant_data: JSON.stringify(reg.participant_data || {}),
      registration_date: reg.registration_date,
      registration_status: nextStatus,
    });

    var updatedAct = adjustActivityCapacity_(reg.activity_id, prevStatus, nextStatus);
    return { ok: true, registration: reg, activity: updatedAct };
  } finally {
    lock.releaseLock();
  }
}

function handleDeleteRegistration_(user, regId) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var regs = getAllRegistrations_();
    var reg = null;
    for (var i = 0; i < regs.length; i += 1) {
      if (regs[i].registration_id === regId) {
        reg = regs[i];
        break;
      }
    }
    if (!reg) return { ok: false, error: 'Registration record not found.' };

    assertCanAccessActivity_(user, reg.activity_id);
    getSpreadsheet_().getSheetByName(SHEET_NAMES.REGISTRATIONS).deleteRow(reg._rowIndex);

    var updatedAct = adjustActivityCapacity_(reg.activity_id, reg.registration_status, 'Cancelled');
    return { ok: true, activity: updatedAct };
  } finally {
    lock.releaseLock();
  }
}

function adjustActivityCapacity_(activityId, oldStatus, newStatus) {
  var activities = getAllActivities_();
  var act = null;
  for (var i = 0; i < activities.length; i += 1) {
    if (activities[i].activity_id === activityId) {
      act = activities[i];
      break;
    }
  }
  if (!act) return null;

  var wasActive = Boolean(ACTIVE_SPOT_STATUSES[oldStatus]);
  var isActive = Boolean(ACTIVE_SPOT_STATUSES[newStatus]);
  if (wasActive === isActive) return act;

  act.registered_count = Math.max(0, Number(act.registered_count || 0) + (isActive ? 1 : -1));
  if (act.registered_count >= act.capacity && act.status === 'Registration Open') {
    act.status = 'Fully Booked';
  } else if (act.registered_count < act.capacity && act.status === 'Fully Booked') {
    act.status = 'Registration Open';
  }
  act.updated_at = new Date().toISOString();
  updateSheetRow_(SHEET_NAMES.ACTIVITIES, act._rowIndex, act);
  return act;
}

/* ==========================================================================
   USER & ROLE MANAGEMENT (SUPER ADMIN ONLY)
   ========================================================================== */

function handleSaveUser_(actor, input) {
  if (actor.role !== 'Super Admin') {
    return { ok: false, error: 'Only Super Admins can manage coordinator accounts.' };
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var name = String(input.name || '').trim();
    var email = String(input.email || '').trim().toLowerCase();
    var role = input.role === 'Super Admin' ? 'Super Admin' : 'Activity PIC';
    var status = input.account_status === 'Suspended' ? 'Suspended' : 'Active';
    var assigned = Array.isArray(input.assigned_activities) ? input.assigned_activities.map(String) : [];

    if (name.length < 2) return { ok: false, error: 'Coordinator name is required.' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'Valid email is required.' };

    var users = getAllUsers_();
    var existing = null;
    for (var i = 0; i < users.length; i += 1) {
      if (input.user_id && users[i].user_id === input.user_id) {
        existing = users[i];
      } else if (users[i].email === email && users[i].user_id !== input.user_id) {
        return { ok: false, error: 'Another user with this email already exists.' };
      }
    }

    if (existing) {
      var nextHash = existing.password_hash;
      if (input.password) {
        if (String(input.password).length < 8) {
          return { ok: false, error: 'New password must be at least 8 characters.' };
        }
        nextHash = hashPassword_(input.password);
      }
      var updated = {
        user_id: existing.user_id,
        name: name,
        email: email,
        password_hash: nextHash,
        role: role,
        assigned_activities: JSON.stringify(role === 'Super Admin' ? [] : assigned),
        account_status: status,
      };
      updateSheetRow_(SHEET_NAMES.USERS, existing._rowIndex, updated);
      return {
        ok: true,
        user: {
          user_id: updated.user_id,
          name: updated.name,
          email: updated.email,
          role: updated.role,
          assigned_activities: role === 'Super Admin' ? [] : assigned,
          account_status: updated.account_status,
        },
      };
    }

    if (!input.password || String(input.password).length < 8) {
      return { ok: false, error: 'Initial password must be at least 8 characters.' };
    }
    var maxId = users.reduce(function (max, u) {
      var m = String(u.user_id || '').match(/USR-(\d+)/i);
      var n = m ? Number(m[1]) : 0;
      return n > max ? n : max;
    }, 0);
    var newUserId = 'USR-' + ('000' + (maxId + 1)).slice(-3);

    var createdRow = {
      user_id: newUserId,
      name: name,
      email: email,
      password_hash: hashPassword_(input.password),
      role: role,
      assigned_activities: JSON.stringify(role === 'Super Admin' ? [] : assigned),
      account_status: status,
    };
    appendSheetRow_(SHEET_NAMES.USERS, createdRow);

    return {
      ok: true,
      user: {
        user_id: newUserId,
        name: name,
        email: email,
        role: role,
        assigned_activities: role === 'Super Admin' ? [] : assigned,
        account_status: status,
      },
    };
  } finally {
    lock.releaseLock();
  }
}

/* ==========================================================================
   GOOGLE DRIVE FILE HELPER & RESPONSE UTIL
   ========================================================================== */

function saveDataUrlToDrive_(dataUrl, baseName, isPosterImage) {
  var match = String(dataUrl || '').match(/^data:([a-zA-Z0-9.+\-\/]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Invalid uploaded file format.');
  }
  var mime = match[1];
  var base64Data = match[2];
  var allowedMimes = isPosterImage
    ? ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
    : ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf'];
  if (allowedMimes.indexOf(mime) === -1) {
    throw new Error('Unsupported file type: ' + mime);
  }

  var bytes = Utilities.base64Decode(base64Data);
  var maxBytes = isPosterImage ? 2 * 1024 * 1024 : 5 * 1024 * 1024;
  if (bytes.length > maxBytes) {
    throw new Error('Uploaded file exceeds the maximum allowed size.');
  }

  var safeName = String(baseName || 'upload').replace(/[^a-zA-Z0-9._-]/g, '_');
  var blob = Utilities.newBlob(bytes, mime, safeName);

  var folders = DriveApp.getFoldersByName(DRIVE_UPLOAD_FOLDER);
  var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(DRIVE_UPLOAD_FOLDER);
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  if (isPosterImage) {
    return 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w1200';
  }
  return file.getUrl();
}

function jsonResponse_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(ContentService.MimeType.JSON);
}
