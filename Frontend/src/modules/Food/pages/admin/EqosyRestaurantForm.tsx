import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Upload,
} from 'lucide-react';
import { AdminStoreSummary, AdminZone } from '../../../../types';
import {
  adminAddRestaurantViaApi,
  adminUpdateRestaurantViaApi,
} from '../../../../services/api';

const CUISINES_OPTIONS = [
  'North Indian',
  'South Indian',
  'Chinese',
  'Pizza',
  'Burgers',
  'Bakery',
  'Cafe',
  'Biryani',
];

const DAYS_OF_WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const sanitizeDigits = (v = '') => v.replace(/\D/g, '');
const sanitizePan = (v = '') => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
const sanitizeGst = (v = '') => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15);
const sanitizeFssai = (v = '') => v.replace(/\D/g, '').slice(0, 14);
const sanitizeIfsc = (v = '') => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11);

interface NominatimLoc {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  address?: {
    suburb?: string;
    neighbourhood?: string;
    city_district?: string;
    locality?: string;
    city?: string;
    town?: string;
    village?: string;
    state?: string;
    postcode?: string;
  };
}

export const EqosyRestaurantForm: React.FC<{
  editingStore: AdminStoreSummary | null;
  zones: AdminZone[];
  onCancel: () => void;
  onSaved: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ editingStore, zones, onCancel, onSaved, onToast }) => {
  const isEdit = Boolean(editingStore);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [saving, setSaving] = useState(false);

  // Step 1: Basic Info + Owner + Location
  const [restaurantName, setRestaurantName] = useState(editingStore?.name || '');
  const [pureVegRestaurant, setPureVegRestaurant] = useState<boolean>(
    Boolean(editingStore?.pureVegRestaurant)
  );
  const [pricingAttributes, setPricingAttributes] = useState<string[]>(
    editingStore?.pricingAttributes || []
  );
  const [ownerName, setOwnerName] = useState(editingStore?.ownerName || '');
  const [ownerEmail, setOwnerEmail] = useState(editingStore?.ownerEmail || '');
  const [ownerPhone, setOwnerPhone] = useState(editingStore?.phone || '');
  const [primaryContactNumber, setPrimaryContactNumber] = useState(
    editingStore?.primaryContactNumber || editingStore?.phone || ''
  );
  const [zoneId, setZoneId] = useState(editingStore?.zoneId || zones[0]?.id || '');

  const [locationSearch, setLocationSearch] = useState(editingStore?.address || '');
  const [locSuggestions, setLocSuggestions] = useState<NominatimLoc[]>([]);
  const [searchingLoc, setSearchingLoc] = useState(false);

  const [area, setArea] = useState(editingStore?.area || '');
  const [city, setCity] = useState(editingStore?.city || 'Noida');
  const [addressLine1, setAddressLine1] = useState(editingStore?.address || '');
  const [stateName, setStateName] = useState(editingStore?.state || 'Uttar Pradesh');
  const [pincode, setPincode] = useState(editingStore?.pincode || '');
  const [landmark, setLandmark] = useState(editingStore?.landmark || '');
  const [latitude, setLatitude] = useState(
    editingStore?.latitude !== undefined ? String(editingStore.latitude) : ''
  );
  const [longitude, setLongitude] = useState(
    editingStore?.longitude !== undefined ? String(editingStore.longitude) : ''
  );

  // Step 2: Images, Cuisines & Timings
  const [profileImage, setProfileImage] = useState(editingStore?.profileImage || '');
  const [cuisines, setCuisines] = useState<string[]>(() => {
    if (!editingStore?.cuisine) return ['North Indian', 'Biryani'];
    return editingStore.cuisine
      .split('•')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 3);
  });
  const [openingTime, setOpeningTime] = useState(editingStore?.openingTime || '09:00');
  const [closingTime, setClosingTime] = useState(editingStore?.closingTime || '23:00');
  const [estimatedDeliveryTime, setEstimatedDeliveryTime] = useState(
    editingStore?.eta || '20-25 mins'
  );
  const [rating, setRating] = useState(String(editingStore?.rating || 4.8));
  const [openDays, setOpenDays] = useState<string[]>(
    editingStore?.openDays?.length ? editingStore.openDays : DAYS_OF_WEEK
  );
  const [isOnline, setIsOnline] = useState(editingStore ? editingStore.isOnline : true);
  const [codEnabled, setCodEnabled] = useState(editingStore ? editingStore.codEnabled : true);

  // Step 3: Documents & Bank
  const [panNumber, setPanNumber] = useState(editingStore?.panNumber || '');
  const [nameOnPan, setNameOnPan] = useState(editingStore?.nameOnPan || '');
  const [gstRegistered, setGstRegistered] = useState(Boolean(editingStore?.gstRegistered));
  const [gstNumber, setGstNumber] = useState(editingStore?.gstNumber || '');
  const [gstLegalName, setGstLegalName] = useState(editingStore?.gstLegalName || '');
  const [gstAddress, setGstAddress] = useState(editingStore?.gstAddress || '');
  const [fssaiNumber, setFssaiNumber] = useState(editingStore?.fssaiNumber || '');
  const [fssaiExpiry, setFssaiExpiry] = useState(editingStore?.fssaiExpiry || '');
  const [accountNumber, setAccountNumber] = useState(editingStore?.accountNumber || '');
  const [confirmAccountNumber, setConfirmAccountNumber] = useState(
    editingStore?.accountNumber || ''
  );
  const [ifscCode, setIfscCode] = useState(editingStore?.ifscCode || '');
  const [accountType, setAccountType] = useState(editingStore?.accountType || 'Current');
  const [accountHolderName, setAccountHolderName] = useState(
    editingStore?.accountHolderName || ''
  );

  // Nominatim location search in Step 1
  useEffect(() => {
    if (step !== 1) return;
    const q = locationSearch.trim();
    if (q.length < 3 || q === editingStore?.address) {
      setLocSuggestions([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        setSearchingLoc(true);
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=4&countrycodes=in&q=${encodeURIComponent(
            q
          )}`,
          { headers: { Accept: 'application/json' } }
        );
        const json = (await res.json()) as NominatimLoc[];
        setLocSuggestions(Array.isArray(json) ? json : []);
      } catch {
        setLocSuggestions([]);
      } finally {
        setSearchingLoc(false);
      }
    }, 380);
    return () => window.clearTimeout(timer);
  }, [locationSearch, step, editingStore?.address]);

  const handleProfileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setProfileImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleNextOrSubmit = async () => {
    if (step === 1) {
      if (!restaurantName.trim()) {
        onToast('Restaurant name is required');
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      if (openingTime && closingTime && openingTime >= closingTime) {
        onToast('Closing time must be later than opening time');
        return;
      }
      setStep(3);
      return;
    }

    if (accountNumber && confirmAccountNumber && accountNumber !== confirmAccountNumber) {
      onToast('Bank account numbers do not match');
      return;
    }

    setSaving(true);
    try {
      const fullAddress =
        addressLine1.trim() ||
        [area, city, stateName, pincode].filter(Boolean).join(', ') ||
        'Sector 62, Noida';

      const payload = {
        name: restaurantName.trim(),
        pureVegRestaurant,
        pricingAttributes,
        ownerName: ownerName.trim() || 'Partner Manager',
        ownerEmail: ownerEmail.trim(),
        phone: ownerPhone.trim() || '9811100099',
        primaryContactNumber: primaryContactNumber.trim() || ownerPhone.trim(),
        zoneId,
        address: fullAddress,
        area: area.trim(),
        city: city.trim(),
        state: stateName.trim(),
        pincode: pincode.trim(),
        landmark: landmark.trim(),
        latitude: latitude ? Number(latitude) : undefined,
        longitude: longitude ? Number(longitude) : undefined,
        cuisine: cuisines.length > 0 ? cuisines.join(' • ') : 'North Indian • Biryani',
        openingTime,
        closingTime,
        eta: estimatedDeliveryTime.trim() || '20 mins',
        rating: Number(rating) || 4.8,
        openDays,
        profileImage: profileImage.trim(),
        isOnline,
        codEnabled,
        panNumber: panNumber.trim(),
        nameOnPan: nameOnPan.trim(),
        gstRegistered,
        gstNumber: gstNumber.trim(),
        gstLegalName: gstLegalName.trim(),
        gstAddress: gstAddress.trim(),
        fssaiNumber: fssaiNumber.trim(),
        fssaiExpiry: fssaiExpiry.trim(),
        accountNumber: accountNumber.trim(),
        ifscCode: ifscCode.trim(),
        accountType,
        accountHolderName: accountHolderName.trim(),
      };

      const res = editingStore
        ? await adminUpdateRestaurantViaApi(editingStore.id, payload)
        : await adminAddRestaurantViaApi(payload);

      if (res.error) {
        onToast(res.error);
      } else {
        await onSaved();
        onToast(isEdit ? 'Restaurant updated!' : 'Restaurant created successfully!');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Eqosy AddRestaurant Header */}
      <header className="rounded-xl border border-slate-200 bg-white px-6 py-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              {isEdit ? `Edit Restaurant • ${editingStore?.name}` : 'Add New Restaurant'}
            </h1>
            <p className="text-xs text-slate-500">
              Eqosy multi-step onboarding &amp; compliance form
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {[
            { num: 1 as const, label: '1. Info & Location' },
            { num: 2 as const, label: '2. Menu & Timings' },
            { num: 3 as const, label: '3. Docs & Bank' },
          ].map((s) => (
            <button
              key={s.num}
              type="button"
              onClick={() => setStep(s.num)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                step === s.num
                  ? 'bg-black text-white'
                  : step > s.num
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </header>

      {/* Step 1: Restaurant info + Owner + Contact & Location */}
      {step === 1 && (
        <div className="space-y-5">
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-semibold text-slate-900">Restaurant information</h2>

            <div>
              <label className="text-xs font-semibold text-slate-700">
                Restaurant name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={restaurantName}
                onChange={(e) => setRestaurantName(e.target.value)}
                placeholder="Customers will see this name"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold text-slate-700">
                  Pure veg restaurant? <span className="text-red-500">*</span>
                </label>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPureVegRestaurant(true)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-medium ${
                      pureVegRestaurant
                        ? 'border-green-600 bg-green-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    Yes, Pure Veg
                  </button>
                  <button
                    type="button"
                    onClick={() => setPureVegRestaurant(false)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-medium ${
                      !pureVegRestaurant
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    No, Mixed Menu
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">
                  Pricing perks (Optional)
                </label>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {[
                    { id: 'same_price', label: 'Same price as restaurant' },
                    { id: 'no_packaging', label: 'No packaging charges' },
                  ].map((perk) => {
                    const active = pricingAttributes.includes(perk.id);
                    return (
                      <button
                        key={perk.id}
                        type="button"
                        onClick={() =>
                          setPricingAttributes((prev) =>
                            prev.includes(perk.id)
                              ? prev.filter((x) => x !== perk.id)
                              : [...prev, perk.id]
                          )
                        }
                        className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                          active
                            ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {perk.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-semibold text-slate-900">Owner details</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="text-xs font-semibold text-slate-700">Full name*</label>
                <input
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Owner full name"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Email address*</label>
                <input
                  type="email"
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  placeholder="owner@example.com"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Phone number*</label>
                <input
                  type="tel"
                  maxLength={10}
                  value={ownerPhone}
                  onChange={(e) => setOwnerPhone(sanitizeDigits(e.target.value).slice(0, 10))}
                  placeholder="10-digit mobile number"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-500"
                />
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-semibold text-slate-900">
              Restaurant contact &amp; location
            </h2>

            <div className="relative">
              <label className="text-xs font-semibold text-slate-700">
                Search location (auto-fills Area, City, State, Pincode &amp; Coordinates)
              </label>
              <div className="relative mt-1">
                <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={locationSearch}
                  onChange={(e) => setLocationSearch(e.target.value)}
                  placeholder="Search and select restaurant address..."
                  className="w-full rounded-lg border border-slate-300 pl-9 pr-10 py-2.5 text-sm outline-none focus:border-blue-500"
                />
                {searchingLoc && (
                  <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-orange-500" />
                )}
              </div>

              {locSuggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xl z-40">
                  {locSuggestions.map((s) => (
                    <button
                      key={s.place_id}
                      type="button"
                      onClick={() => {
                        const a = s.address || {};
                        const nextArea =
                          a.suburb || a.neighbourhood || a.city_district || a.locality || '';
                        const nextCity = a.city || a.town || a.village || '';
                        setLocationSearch(s.display_name);
                        setAddressLine1(s.display_name);
                        if (nextArea) setArea(nextArea);
                        if (nextCity) setCity(nextCity);
                        if (a.state) setStateName(a.state);
                        if (a.postcode) setPincode(a.postcode);
                        setLatitude(Number(s.lat).toFixed(6));
                        setLongitude(Number(s.lon).toFixed(6));
                        setLocSuggestions([]);
                      }}
                      className="block w-full border-b border-slate-100 px-4 py-2.5 text-left text-xs text-slate-700 hover:bg-orange-50 last:border-none"
                    >
                      {s.display_name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold text-slate-700">Service zone*</label>
                <select
                  value={zoneId}
                  onChange={(e) => setZoneId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                >
                  <option value="">Select a zone</option>
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name} ({z.city})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">
                  Primary contact number*
                </label>
                <input
                  type="tel"
                  maxLength={10}
                  value={primaryContactNumber}
                  onChange={(e) =>
                    setPrimaryContactNumber(sanitizeDigits(e.target.value).slice(0, 10))
                  }
                  placeholder="Restaurant's primary contact number"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="Area / Sector / Locality*"
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none"
              />
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City*"
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none"
              />
              <input
                type="text"
                value={addressLine1}
                onChange={(e) => setAddressLine1(e.target.value)}
                placeholder="Shop no. / building / full address"
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none sm:col-span-2"
              />
              <input
                type="text"
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                placeholder="State (optional)"
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none"
              />
              <input
                type="text"
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                placeholder="Pin code (optional)"
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none"
              />
              <input
                type="text"
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                placeholder="Nearby landmark (optional)"
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none sm:col-span-2"
              />
            </div>
          </section>
        </div>
      )}

      {/* Step 2: Menu, Photos, Cuisines & Outlet Timings */}
      {step === 2 && (
        <div className="space-y-5">
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
            <h2 className="text-lg font-semibold text-slate-900">Menu &amp; photos</h2>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700">
                Restaurant profile image
              </label>
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100">
                  {profileImage ? (
                    <img
                      src={profileImage}
                      alt="Profile"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="h-6 w-6 text-slate-400" />
                  )}
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50">
                  <Upload className="h-4 w-4" />
                  <span>Upload Image</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleProfileUpload}
                  />
                </label>
                <input
                  type="text"
                  value={profileImage}
                  onChange={(e) => setProfileImage(e.target.value)}
                  placeholder="Or paste image URL..."
                  className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">
                Select cuisines (up to 3)*
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                {CUISINES_OPTIONS.map((c) => {
                  const active = cuisines.includes(c);
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() =>
                        setCuisines((prev) =>
                          prev.includes(c)
                            ? prev.filter((x) => x !== c)
                            : prev.length >= 3
                            ? prev
                            : [...prev, c]
                        )
                      }
                      className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                        active
                          ? 'bg-black text-white'
                          : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                      }`}
                    >
                      {c}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Opening time*
                </label>
                <input
                  type="time"
                  value={openingTime}
                  onChange={(e) => setOpeningTime(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Closing time*
                </label>
                <input
                  type="time"
                  value={closingTime}
                  onChange={(e) => setClosingTime(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Est. delivery time*
                </label>
                <input
                  type="text"
                  value={estimatedDeliveryTime}
                  onChange={(e) => setEstimatedDeliveryTime(e.target.value)}
                  placeholder="20-25 mins"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Rating (1-5)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={1}
                  max={5}
                  value={rating}
                  onChange={(e) => setRating(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Calendar className="h-3.5 w-3.5" />
                <span>Open days*</span>
              </label>
              <div className="grid grid-cols-7 gap-2 max-w-md">
                {DAYS_OF_WEEK.map((day) => {
                  const active = openDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() =>
                        setOpenDays((prev) =>
                          prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
                        )
                      }
                      className={`rounded-lg py-2 text-xs font-semibold transition ${
                        active ? 'bg-black text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap gap-6 border-t border-slate-100 pt-4 text-xs font-semibold text-slate-700">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isOnline}
                  onChange={(e) => setIsOnline(e.target.checked)}
                  className="accent-emerald-600 h-4 w-4"
                />
                Outlet Online (Accepting live orders)
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={codEnabled}
                  onChange={(e) => setCodEnabled(e.target.checked)}
                  className="accent-blue-600 h-4 w-4"
                />
                Cash on Delivery (COD) Enabled
              </label>
            </div>
          </section>
        </div>
      )}

      {/* Step 3: PAN, GST, FSSAI & Bank Account */}
      {step === 3 && (
        <div className="space-y-5">
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-semibold text-slate-900">PAN details</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold text-slate-700">PAN number</label>
                <input
                  type="text"
                  maxLength={10}
                  value={panNumber}
                  onChange={(e) => setPanNumber(sanitizePan(e.target.value))}
                  placeholder="ABCDE1234F"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Name on PAN</label>
                <input
                  type="text"
                  value={nameOnPan}
                  onChange={(e) => setNameOnPan(e.target.value)}
                  placeholder="Legal PAN holder name"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none"
                />
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-semibold text-slate-900">GST details</h2>
            <div className="flex items-center gap-3 text-sm">
              <span className="text-slate-700 font-medium">GST registered?</span>
              <button
                type="button"
                onClick={() => setGstRegistered(true)}
                className={`rounded-full px-3.5 py-1 text-xs font-semibold ${
                  gstRegistered ? 'bg-black text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                Yes
              </button>
              <button
                type="button"
                onClick={() => setGstRegistered(false)}
                className={`rounded-full px-3.5 py-1 text-xs font-semibold ${
                  !gstRegistered ? 'bg-black text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                No
              </button>
            </div>
            {gstRegistered && (
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  maxLength={15}
                  value={gstNumber}
                  onChange={(e) => setGstNumber(sanitizeGst(e.target.value))}
                  placeholder="GST number"
                  className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none"
                />
                <input
                  type="text"
                  value={gstLegalName}
                  onChange={(e) => setGstLegalName(e.target.value)}
                  placeholder="Legal name"
                  className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none"
                />
                <input
                  type="text"
                  value={gstAddress}
                  onChange={(e) => setGstAddress(e.target.value)}
                  placeholder="Registered address"
                  className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none"
                />
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-semibold text-slate-900">FSSAI details</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold text-slate-700">FSSAI number</label>
                <input
                  type="text"
                  maxLength={14}
                  value={fssaiNumber}
                  onChange={(e) => setFssaiNumber(sanitizeFssai(e.target.value))}
                  placeholder="14-digit FSSAI license"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">FSSAI expiry date</label>
                <input
                  type="date"
                  value={fssaiExpiry}
                  onChange={(e) => setFssaiExpiry(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none"
                />
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-semibold text-slate-900">Bank account details</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <input
                type="text"
                maxLength={18}
                value={accountNumber}
                onChange={(e) => setAccountNumber(sanitizeDigits(e.target.value).slice(0, 18))}
                placeholder="Account number"
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none"
              />
              <input
                type="text"
                maxLength={18}
                value={confirmAccountNumber}
                onChange={(e) =>
                  setConfirmAccountNumber(sanitizeDigits(e.target.value).slice(0, 18))
                }
                placeholder="Re-enter account number"
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none"
              />
              <input
                type="text"
                maxLength={11}
                value={ifscCode}
                onChange={(e) => setIfscCode(sanitizeIfsc(e.target.value))}
                placeholder="IFSC code"
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none"
              />
              <select
                value={accountType}
                onChange={(e) => setAccountType(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none"
              >
                <option value="Current">Current Account</option>
                <option value="Saving">Saving Account</option>
              </select>
              <input
                type="text"
                value={accountHolderName}
                onChange={(e) => setAccountHolderName(e.target.value)}
                placeholder="Account holder name"
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none sm:col-span-2"
              />
            </div>
          </section>
        </div>
      )}

      {/* Footer Actions */}
      <footer className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-6 py-4 shadow-sm">
        <button
          type="button"
          onClick={() => (step === 1 ? onCancel() : setStep((s) => (s === 3 ? 2 : 1)))}
          className="rounded-lg border border-slate-300 px-5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          {step === 1 ? 'Cancel' : 'Back'}
        </button>

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleNextOrSubmit()}
          className="inline-flex items-center gap-2 rounded-lg bg-black px-6 py-2.5 text-sm font-bold text-white hover:bg-neutral-800 disabled:opacity-50"
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Saving...</span>
            </>
          ) : step < 3 ? (
            <span>Continue →</span>
          ) : (
            <>
              <CheckCircle2 className="h-4 w-4" />
              <span>{isEdit ? 'Save Changes' : 'Create Restaurant'}</span>
            </>
          )}
        </button>
      </footer>
    </div>
  );
};
