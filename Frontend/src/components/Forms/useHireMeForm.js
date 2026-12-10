import { useState, useCallback, useRef } from 'react';

// ── Dynamic copy per inquiry type ───────────────────────────────────────────
export const INQUIRY_META = {
  job: {
    companyLabel: 'Company Name',
    companyPlaceholder: 'e.g. Google, Infosys, Startup Inc.',
    descriptionPlaceholder:
      "Tell me about the role, team culture, tech stack, and what you're looking for in a candidate...",
  },
  freelance: {
    companyLabel: 'Organization / Client Name',
    companyPlaceholder: 'e.g. Acme Corp or your name',
    descriptionPlaceholder:
      'Describe the project scope, timeline, key deliverables, and budget range...',
  },
  collab: {
    companyLabel: 'Project / Initiative Name',
    companyPlaceholder: 'e.g. Open-source project, startup idea',
    descriptionPlaceholder:
      'What are you building? What kind of collaboration do you have in mind?...',
  },
  other: {
    companyLabel: 'Organization (if any)',
    companyPlaceholder: 'e.g. University, community group',
    descriptionPlaceholder: "What's on your mind? Feel free to share anything...",
  },
};

const DEFAULT_META = {
  companyLabel: 'Company / Organization',
  companyPlaceholder: 'Your company or organization',
  descriptionPlaceholder: 'Tell me about your project, idea, or opportunity...',
};

// ── Validation ───────────────────────────────────────────────────────────────
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[\d\s\-().]{7,25}$/;
const URL_RE   = /^https?:\/\//i;

const FIELD_ORDER = ['inquiryType', 'name', 'email', 'company', 'phone', 'website', 'description'];

function isValidWebsiteUrl(rawUrl) {
  if (!URL_RE.test(rawUrl)) return false;
  try {
    const parsed = new URL(rawUrl);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      Boolean(parsed.hostname) &&
      parsed.hostname.includes('.')
    );
  } catch {
    return false;
  }
}

function validate(values) {
  const e = {};

  if (!values.inquiryType)
    e.inquiryType = 'Please select an inquiry type';

  const name = values.name.trim();
  if (!name)                  e.name = 'Your name is required';
  else if (name.length < 2)   e.name = 'Name must be at least 2 characters';
  else if (name.length > 80)  e.name = 'Name must be under 80 characters';

  const email = values.email.trim();
  if (!email)                     e.email = 'Your work email is required';
  else if (!EMAIL_RE.test(email)) e.email = 'Please enter a valid email address';

  const company = values.company.trim();
  if (!company)                  e.company = 'This field is required';
  else if (company.length < 2)   e.company = 'Must be at least 2 characters';
  else if (company.length > 100) e.company = 'Must be under 100 characters';

  const phone = values.phone.trim();
  if (phone && !PHONE_RE.test(phone))
    e.phone = 'Please enter a valid phone number';

  const website = values.website.trim();
  if (website && !isValidWebsiteUrl(website))
    e.website = 'Please enter a valid URL (e.g. https://example.com)';

  const desc = values.description.trim();
  if (!desc)                   e.description = 'Please describe your inquiry';
  else if (desc.length < 30)   e.description = 'Please provide at least 30 characters';
  else if (desc.length > 1000) e.description = 'Maximum 1000 characters allowed';

  return e;
}

function validateOne(name, value, allValues) {
  return validate({ ...allValues, [name]: value })[name] || '';
}

// ── Initial state ────────────────────────────────────────────────────────────
const INITIAL = {
  inquiryType: '',
  name: '',
  email: '',
  company: '',
  phone: '',
  website: '',
  description: '',
  _gotcha: '',
};

// ── Backend API endpoint resolution ───────────────────────────────────────────
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);
const LOCALHOST_URL_RE = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/|$)/i;

function isRunningLocally() {
  if (import.meta.env.DEV) return true;
  if (typeof window === 'undefined') return false;
  return LOCAL_HOSTS.has(window.location.hostname);
}

/**
 * Resolves the inquiry POST endpoint from VITE_API_BASE_URL (or VITE_API_ENDPOINT),
 * normalizing trailing slashes or accidental `/api/v1` suffixes and preventing
 * production builds from calling localhost.
 */
function resolveInquiryEndpoint() {
  const configured = (
    import.meta.env.VITE_API_BASE_URL ||
    import.meta.env.VITE_API_ENDPOINT ||
    ''
  ).trim();

  const localEnv = isRunningLocally();
  const baseOrFull = configured || (localEnv ? 'http://localhost:5000' : '');

  if (!baseOrFull) {
    return {
      url: '',
      configError:
        'Contact API endpoint is not configured for production (VITE_API_BASE_URL is missing).',
    };
  }

  if (!localEnv && LOCALHOST_URL_RE.test(baseOrFull)) {
    return {
      url: '',
      configError:
        'Contact API endpoint is misconfigured for production (points to localhost).',
    };
  }

  const normalized = baseOrFull
    .replace(/\/+$/, '')
    .replace(/\/api\/v1\/inquiries$/i, '')
    .replace(/\/api\/v1$/i, '');

  return {
    url: `${normalized}/api/v1/inquiries`,
    configError: '',
  };
}

// ── Hook ─────────────────────────────────────────────────────────────────────
export function useHireMeForm() {
  const [values, setValues]           = useState(INITIAL);
  const [errors, setErrors]           = useState({});
  const [touched, setTouched]         = useState({});
  const [status, setStatus]           = useState('idle');
  const [serverError, setServerError] = useState('');
  const isSubmittingRef               = useRef(false);

  const meta = INQUIRY_META[values.inquiryType] ?? DEFAULT_META;

  const handleChange = useCallback((e) => {
    const { name, value } = e.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => {
      if (!prev[name]) return prev;
      const err = validateOne(name, value, { ...values, [name]: value });
      return { ...prev, [name]: err };
    });
  }, [values]);

  const handleBlur = useCallback((e) => {
    let { name, value } = e.target;
    if (name === 'website') {
      const trimmed = value.trim();
      if (trimmed && !URL_RE.test(trimmed)) {
        value = `https://${trimmed}`;
        setValues((prev) => ({ ...prev, website: value }));
      }
    }
    setTouched((prev) => ({ ...prev, [name]: true }));
    setErrors((prev) => ({
      ...prev,
      [name]: validateOne(name, value, { ...values, [name]: value }),
    }));
  }, [values]);

  const validateAll = useCallback(() => {
    const allErrors = validate(values);
    setErrors(allErrors);
    const touchAll = FIELD_ORDER.reduce((acc, k) => ({ ...acc, [k]: true }), {});
    setTouched(touchAll);
    if (Object.keys(allErrors).length > 0) {
      const firstKey = FIELD_ORDER.find((k) => allErrors[k]);
      if (firstKey) setTimeout(() => document.getElementById(firstKey)?.focus(), 50);
      return false;
    }
    return true;
  }, [values]);

  const handleSubmit = useCallback(async (e) => {
    e.preventDefault();
    if (isSubmittingRef.current) return true;
    if (values._gotcha) return false;
    if (!validateAll()) return false;

    const { url: endpoint, configError } = resolveInquiryEndpoint();
    if (configError || !endpoint) {
      console.error('[HireMeForm]', configError);
      setServerError('The contact service is temporarily unavailable.');
      setStatus('error');
      return true;
    }

    isSubmittingRef.current = true;
    setServerError('');
    setStatus('loading');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25_000);

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          inquiryType: values.inquiryType,
          name: values.name.trim(),
          email: values.email.trim(),
          company: values.company.trim(),
          phone: values.phone.trim() ? values.phone.trim() : undefined,
          website: values.website.trim() ? values.website.trim() : undefined,
          description: values.description.trim(),
          _gotcha: values._gotcha || '',
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      const contentType = res.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? await res.json().catch(() => null)
        : null;

      if (res.ok && data?.success === true) {
        setStatus('success');
        return true;
      }

      if (res.status === 429) {
        setServerError(data?.message || '');
        setStatus('rate-limited');
        return true;
      }

      if (res.status === 400 && Array.isArray(data?.errors) && data.errors.length > 0) {
        const fieldErrors = {};
        const touchUpdates = {};
        for (const item of data.errors) {
          if (item?.field && item?.message) {
            fieldErrors[item.field] = item.message;
            touchUpdates[item.field] = true;
          }
        }
        if (Object.keys(fieldErrors).length > 0) {
          setErrors((prev) => ({ ...prev, ...fieldErrors }));
          setTouched((prev) => ({ ...prev, ...touchUpdates }));
        }
      }

      const message =
        data?.errors?.[0]?.message ||
        data?.message ||
        (!contentType.includes('application/json')
          ? 'Received an unexpected response from the server.'
          : '');

      setServerError(message);
      setStatus('error');
    } catch (err) {
      clearTimeout(timeout);
      if (err?.name === 'AbortError') {
        setServerError('Request timed out while waiting for the server.');
      } else if (isRunningLocally()) {
        setServerError('Unable to reach the backend server (http://localhost:5000). Please make sure the backend is running and try again.');
      } else {
        setServerError('Unable to reach the server. Please check your connection.');
      }
      setStatus('error');
    } finally {
      isSubmittingRef.current = false;
    }
    return true;
  }, [values, validateAll]);

  const reset = useCallback(() => {
    isSubmittingRef.current = false;
    setValues(INITIAL);
    setErrors({});
    setTouched({});
    setStatus('idle');
    setServerError('');
  }, []);

  return {
    values,
    errors,
    touched,
    status,
    serverError,
    meta,
    handleChange,
    handleBlur,
    handleSubmit,
    reset,
  };
}
