import { latestModel, latestOpenRouterModel, textFromContent } from '../utils/models';
import { useEffect, useRef, useState } from 'react';
import { XIcon, CameraIcon, ImageIcon, SpinnerGapIcon, CheckIcon, TrashIcon, BookmarkSimpleIcon } from '@phosphor-icons/react';
import { useNutritionLogs } from '../hooks/useNutritionLogs';
import { useSettings } from '../hooks/useSettings';
import { useFoodLibrary } from '../hooks/useFoodLibrary';
import { parseFoodInput, parsePortionNote, unitToBaseQuantity, scaleFood, shareOfItem, round1 } from '../utils/foodLibrary';
import { resolveNutrition, resolveFromPhoto, searchSuggestions } from '../utils/nutritionResolver';
import { createLibraryFood } from '../utils/dataSchemas';
import { detectBarcodeFromDataUrl } from '../utils/barcodeScan';
import { lookupBarcode } from '../utils/openFoodFacts';
import FoodSuggestions from './food/FoodSuggestions';
import QuantitySheet from './food/QuantitySheet';
import { FIELD, PANEL, PANEL_CLOSE, SQUARE, SQUARE_MAIN } from './food/loggerStyles';
import { explainError, httpError, needsKey } from '../utils/aiErrors';
import { hideToast, showToast } from '../utils/toast';
import BottomSheet from './ui/BottomSheet';
import Button from './ui/Button';
import Chip from './ui/Chip';
import ErrorNotice from './ui/ErrorNotice';

// A meal left half built to go and add a key, picked up when the logger next opens
let unfinished = null;

const SHARES = [['Whole', 1], ['½', 1 / 2, 'Half'], ['⅓', 1 / 3, 'A third'], ['¼', 1 / 4, 'A quarter']];

const ITEM_GRID = 'grid grid-cols-[1fr_52px_52px_72px]';

// "180g · Carbs 0g · Fat 4g". AI estimates have no amount.
function itemDetail({ quantity, unit, carbs, fat }) {
  const amount = quantity && (unit === 'g' || unit === 'ml' ? `${quantity}${unit}` : `${quantity} ${unit}`);
  return [amount, `Carbs ${carbs ?? '–'}g`, `Fat ${fat ?? '–'}g`].filter(Boolean).join(' · ');
}

// A number that can be typed over. Kept only if it was actually changed.
function NumberField({ label, value, color, onChange }) {
  const [text, setText] = useState(null);
  const finish = () => {
    if (text !== null) onChange(round1(parseFloat(text) || 0));
    setText(null);
  };
  return (
    <input
      type="number"
      inputMode="decimal"
      aria-label={label}
      value={text ?? value}
      onChange={(e) => setText(e.target.value)}
      onBlur={finish}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      className={`w-full h-11 px-0.5 rounded-[9px] border border-transparent bg-transparent text-right font-serif text-[15px] ${color} focus:outline-none focus:border-accent focus:bg-bg`}
    />
  );
}

export default function MealLogger({ onClose }) {
  const { logMeal } = useNutritionLogs();
  const { isConfigured } = useSettings();
  const { foods, meals: savedMeals, saveFood, saveMeal, touch } = useFoodLibrary();
  const fileInputRef = useRef(null);
  const draftInputRef = useRef(null);

  const [items, setItems] = useState(unfinished?.items ?? []);
  const [pendingItems, setPendingItems] = useState(unfinished?.pendingItems ?? []); // photo items awaiting note + AI call
  const [confirmingIndex, setConfirmingIndex] = useState(null);
  const [draft, setDraft] = useState(unfinished?.draft ?? '');
  const [estimating, setEstimating] = useState(false);
  const [error, setError] = useState(null);
  const [quantityFood, setQuantityFood] = useState(null); // { food, initialQuantity } | null
  const [namingMeal, setNamingMeal] = useState(false);
  const [mealName, setMealName] = useState('');
  const [savedFlash, setSavedFlash] = useState(null); // item index that just got saved
  const [splitting, setSplitting] = useState(false);
  const [share, setShare] = useState(1); // how much of the recipe you ate
  const undoToast = useRef(null);

  useEffect(() => { unfinished = null; }, []);

  // An Undo for this meal makes no sense once the logger has closed
  useEffect(() => () => hideToast(undoToast.current), []);

  // What gets logged. Saving a meal keeps the whole recipe.
  const eaten = share === 1 ? items : items.map((item) => shareOfItem(item, share));
  const totals = eaten.reduce(
    (acc, item) => ({
      calories: round1(acc.calories + (Number(item.calories) || 0)),
      protein: round1(acc.protein + (Number(item.protein) || 0)),
      carbs: round1(acc.carbs + (Number(item.carbs) || 0)),
      fat: round1(acc.fat + (Number(item.fat) || 0)),
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );

  // Live, network-free suggestions: personal library + bundled CoFID.
  const suggestions = draft.trim().length >= 2
    ? searchSuggestions(parseFoodInput(draft).name, { library: foods, meals: savedMeals })
    : { foods: [], meals: [] };

  const addScaledItem = (item) => {
    setItems((prev) => [...prev, item]);
    setDraft('');
    setQuantityFood(null);
    draftInputRef.current?.focus();
  };

  const addFoodScaled = (food, quantity) => {
    if (food.id) touch(food.id);
    addScaledItem({ name: food.name, quantity, unit: food.base.unit, ...scaleFood(food, quantity), source: food.source });
  };

  // Pick a resolved food and apply whatever quantity was typed. "Good enough,
  // zero friction": any time a quantity can be determined AT ALL — exact,
  // standard-weight conversion, word/fraction, or AI-estimated — log it
  // directly, no confirm tap. The confirm sheet is reserved for the one
  // genuine fallback: no quantity info was given at all.
  const pickFood = async (food) => {
    const parsed = parseFoodInput(draft);
    const conv = unitToBaseQuantity(parsed, food);

    if (conv?.exact) { addFoodScaled(food, conv.quantity); return; }
    if (conv && conv.quantity != null) { addFoodScaled(food, conv.quantity); return; }
    if (parsed.quantityMultiplier != null) {
      addFoodScaled(food, round1(parsed.quantityMultiplier * food.base.amount));
      return;
    }
    if (conv?.needsConversion && isConfigured()) {
      try {
        const q = await estimatePortionQuantity(food, draft.trim());
        addFoodScaled(food, q);
        return;
      } catch { /* fall through to a base-amount sheet */ }
    }
    setQuantityFood({ food, initialQuantity: food.base.amount });
  };

  const pickMeal = (meal) => {
    touch(meal.id);
    setItems((prev) => [...prev, ...meal.components.map((c) => ({ ...c, source: 'manual' }))]);
    setDraft('');
    draftInputRef.current?.focus();
  };

  const handleEstimate = async () => {
    if (!draft.trim() || estimating) return;
    setError(null);
    const parsed = parseFoodInput(draft.trim());
    // Enter (no suggestion tapped) means none of the visible library/CoFID
    // candidates were right — skip straight to Open Food Facts, then AI.
    // Trusting a library/CoFID match here is exactly what tapping the
    // dropdown is for; Enter never silently commits one on your behalf.
    setEstimating(true);
    try {
      const resolved = await resolveNutrition({ query: parsed.name });
      if (resolved) { await pickFood(resolved.food); return; }
      // Nothing on OFF either — AI estimate on the whole phrase.
      if (!isConfigured()) {
        // Offline, the food search itself may be what failed
        setError(navigator.onLine ? needsKey("Couldn't find that food. Add an API key and Satis can estimate it for you.") : explainError(new TypeError('Failed to fetch')));
        return;
      }
      const item = await estimateItem(draft.trim());
      setItems((prev) => [...prev, item]);
      setDraft('');
      draftInputRef.current?.focus();
    } catch (err) {
      console.error('Estimate failed:', err);
      setError(explainError(err, "Couldn't work that one out. Try again, or describe it another way."));
    } finally {
      setEstimating(false);
    }
  };

  const handleDraftKey = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); handleEstimate(); }
  };

  const handleRemove = (index) => {
    const item = items[index];
    setItems((prev) => prev.filter((_, i) => i !== index));
    undoToast.current = showToast('Item removed', { onUndo: () => setItems((prev) => prev.toSpliced(index, 0, item)) });
  };

  const editItem = (index, changes) => setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...changes } : item)));

  const saveItemToLibrary = (item, index) => {
    // The item's macros are for its logged quantity → store as a per-that-amount base food.
    const base = { amount: item.quantity || 1, unit: item.unit || 'serving' };
    saveFood(createLibraryFood({
      name: item.name, base,
      source: item.source === 'ai' ? 'manual' : (item.source || 'manual'),
      calories: item.calories, protein: item.protein, carbs: item.carbs, fat: item.fat,
    }));
    setSavedFlash(index);
    setTimeout(() => setSavedFlash((cur) => (cur === index ? null : cur)), 1500);
  };

  const doSaveMeal = () => {
    if (!mealName.trim() || items.length === 0) return;
    saveMeal(mealName.trim(), items);
    setMealName('');
    setNamingMeal(false);
  };

  const updatePendingNote = (index, value) => {
    setPendingItems((prev) => prev.map((item, i) => i === index ? { ...item, note: value } : item));
  };

  // Apply a portion note to an identified food in one shot: resolve the note to a
  // quantity deterministically or via AI estimate and log directly (zero
  // friction) — the confirm sheet is only a fallback for a genuinely empty note.
  const applyPortion = async (food, note) => {
    const parsed = parsePortionNote(note, food);
    if (parsed?.quantity) { addFoodScaled(food, parsed.quantity); return; }
    if (parsed?.estimate && isConfigured()) {
      try {
        const q = await estimatePortionQuantity(food, note);
        addFoodScaled(food, q);
        return;
      } catch { /* fall through to a plain confirm sheet */ }
    }
    setQuantityFood({ food, initialQuantity: food.base.amount });
  };

  // Photo/scan → detect barcode → OFF, else AI-identify → cross-reference DB →
  // one-shot portion from the note.
  const confirmPortion = async (index) => {
    const pending = pendingItems[index];
    if (confirmingIndex === index) return;
    setConfirmingIndex(index);
    setError(null);
    const note = pending.note.trim();
    try {
      // 1. Barcode wins when present (most accurate, no AI needed).
      const code = await detectBarcodeFromDataUrl(pending.base64);
      if (code) {
        const food = await lookupBarcode(code);
        if (food) {
          setPendingItems((prev) => prev.filter((_, i) => i !== index));
          await applyPortion(food, note);
          return;
        }
      }
      // 2. Otherwise identify with the AI (label/packaged/meal).
      if (!isConfigured()) {
        setError(needsKey("There's no barcode in that photo. Add an API key and Satis can read labels and meals too."));
        return;
      }
      const ident = await identifyPhoto(pending.base64, note || 'a normal portion');
      if (ident.type === 'meal') {
        const m = ident.mealEstimate || {};
        setItems((prev) => [...prev, {
          name: ident.name || 'Meal', quantity: 1, unit: 'serving',
          calories: m.calories || 0, protein: m.protein || 0, carbs: m.carbs || 0, fat: m.fat || 0, source: 'ai',
        }]);
        setPendingItems((prev) => prev.filter((_, i) => i !== index));
        return;
      }
      const resolved = await resolveFromPhoto(ident);
      if (!resolved) { setError({ text: "Couldn't read that photo. Type the food instead." }); return; }
      setPendingItems((prev) => prev.filter((_, i) => i !== index));
      await applyPortion(resolved.food, note);
    } catch (err) {
      console.error('Photo failed:', err);
      setError({ ...(err.photoUnsupported ? { text: err.message } : explainError(err, "Couldn't read that photo. Try again, or type the food instead.")), photo: index });
    } finally {
      setConfirmingIndex(null);
    }
  };

  const dismissPending = (index) => {
    setError(null);
    setPendingItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handlePhotoCapture = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const base64 = await fileToBase64(file);
      setPendingItems((prev) => [...prev, { base64, note: '' }]);
    } catch {
      setError({ text: "Couldn't open that photo. Try another one." });
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmit = () => {
    if (items.length === 0) return;
    logMeal(eaten, totals, false);
    onClose();
  };

  const openPicker = (camera) => {
    if (camera) fileInputRef.current.setAttribute('capture', 'environment');
    else fileInputRef.current.removeAttribute('capture');
    fileInputRef.current.click();
  };

  const photoButton = `${SQUARE} bg-surface border border-border text-text-muted`;
  const footer = (
    <>
      {items.length > 0 && (
        <div className="mb-1 text-[13px] text-text-muted">
          {splitting && (
            <div role="group" aria-label="How much of it did you eat?" className="mb-3">
              <p className="mb-2 text-text">How much of it did you eat?</p>
              <div className="flex gap-1.5">
                {SHARES.map(([label, amount, spoken]) => (
                  <Chip key={label} variant="portion" className="min-h-11" aria-label={spoken} selected={share === amount} onClick={() => setShare(amount)}>{label}</Chip>
                ))}
              </div>
            </div>
          )}
          <div className="flex items-baseline justify-between gap-3">
            <span>{share === 1 ? 'Total' : 'Your share'}</span>
            <span className="whitespace-nowrap">
              <span className="font-serif text-[17px] text-warning">{Math.round(totals.calories).toLocaleString('en-GB')}</span> kcal ·{' '}
              <span className="font-serif text-[17px] text-clay">{Math.round(totals.protein)}</span>g protein
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <button type="button" onClick={() => { setSplitting((v) => !v); setShare(1); }} className="min-h-11 text-left text-accent">
              {splitting ? "Don't split it" : 'Cooked for more than you? Split it'}
            </button>
            <span className="text-xs whitespace-nowrap">Carbs {Math.round(totals.carbs)}g · Fat {Math.round(totals.fat)}g</span>
          </div>
        </div>
      )}

      {namingMeal && (
        <div className="flex gap-2 mb-3">
          <input
            type="text"
            aria-label="Meal name"
            placeholder="e.g. My usual breakfast"
            value={mealName}
            onChange={(e) => setMealName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && doSaveMeal()}
            enterKeyHint="done"
            autoFocus
            className={`${FIELD} flex-1`}
          />
          <Button variant="secondary" onClick={doSaveMeal} disabled={!mealName.trim()}>Save</Button>
        </div>
      )}

      <div className="flex gap-2.5">
        <Button variant="secondary" onClick={() => setNamingMeal((v) => !v)} disabled={items.length === 0} title="Save these items as a reusable meal">
          Save meal
        </Button>
        <Button className="flex-1" onClick={handleSubmit} disabled={items.length === 0}>Log meal</Button>
      </div>
    </>
  );

  return (
    <BottomSheet title="Log a meal" onClose={onClose} closeOnOutsideTap={items.length === 0} footer={footer}>
      <div className="space-y-2.5">
        <div className="flex gap-1.5">
          <input
            ref={draftInputRef}
            type="text"
            aria-label="Food"
            placeholder="320g roast beef, 2 eggs…"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleDraftKey}
            enterKeyHint="send"
            disabled={estimating}
            className={`${FIELD} flex-1`}
          />
          <button type="button" onClick={() => openPicker(true)} disabled={estimating} aria-label="Photo of a barcode, label or plate" className={photoButton}>
            <CameraIcon size={20} />
          </button>
          <button type="button" onClick={() => openPicker(false)} disabled={estimating} aria-label="Choose from gallery" className={photoButton}>
            <ImageIcon size={20} />
          </button>
          <button type="button" onClick={handleEstimate} disabled={!draft.trim() || estimating} aria-label="Add" className={SQUARE_MAIN}>
            {estimating ? <SpinnerGapIcon size={20} className="animate-spin" /> : <CheckIcon size={20} />}
          </button>
        </div>
        <input ref={fileInputRef} type="file" accept="image/*" onChange={handlePhotoCapture} className="hidden" />

        {/* Amount sheet, or live suggestions */}
        {quantityFood ? (
          <QuantitySheet
            food={quantityFood.food}
            initialQuantity={quantityFood.initialQuantity}
            onConfirm={(item) => { if (quantityFood.food.id) touch(quantityFood.food.id); addScaledItem(item); }}
            onCancel={() => setQuantityFood(null)}
            onEstimateQuantity={isConfigured() ? (description) => estimatePortionQuantity(quantityFood.food, description) : undefined}
          />
        ) : (
          <FoodSuggestions results={suggestions} library={foods} onPickFood={pickFood} onPickMeal={pickMeal} />
        )}

        {/* Photos waiting for an optional amount before they are read */}
        {pendingItems.map((item, i) => (
          <div key={i} className={PANEL}>
            <div className="flex items-center gap-2.5">
              <CameraIcon size={18} className="shrink-0 text-accent" />
              <span className="flex-1 text-sm">How much did you have? <span className="text-text-muted">(optional)</span></span>
              <button type="button" onClick={() => dismissPending(i)} aria-label="Remove photo" className={PANEL_CLOSE}><XIcon size={18} /></button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                aria-label="Amount"
                placeholder="Half a pack, a big bowl, 120g"
                value={item.note}
                onChange={(e) => updatePendingNote(i, e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') confirmPortion(i); }}
                enterKeyHint="send"
                autoFocus={i === 0}
                disabled={confirmingIndex === i}
                className={`${FIELD} bg-bg! flex-1`}
              />
              <button type="button" onClick={() => confirmPortion(i)} disabled={confirmingIndex === i} aria-label="Read the photo" className={SQUARE_MAIN}>
                {confirmingIndex === i ? <SpinnerGapIcon size={20} className="animate-spin" /> : <CheckIcon size={20} />}
              </button>
            </div>
          </div>
        ))}

        <ErrorNotice
          error={error}
          onRetry={() => (error.photo === undefined ? handleEstimate() : confirmPortion(error.photo))}
          onOpenSettings={() => { unfinished = { items, pendingItems, draft }; onClose(); }}
        />

        {items.length > 0 && (
          <div className="pt-2">
            <div className={`${ITEM_GRID} pb-1.5 text-xs text-text-muted`}>
              <span>Item</span><span className="text-right">kcal</span><span className="text-right">Protein</span>
            </div>
            {items.map((item, index) => (
              <div key={index} className={`${ITEM_GRID} items-center min-h-14 border-t border-border`}>
                <span className="min-w-0">
                  <span className="block text-sm truncate" title={item.name}>{item.name}</span>
                  <span className="block text-xs text-text-muted truncate">{itemDetail(item)}</span>
                </span>
                <NumberField label={`${item.name}, calories`} value={item.calories} color="text-warning" onChange={(calories) => editItem(index, { calories })} />
                <NumberField label={`${item.name}, protein`} value={item.protein} color="text-clay" onChange={(protein) => editItem(index, { protein })} />
                <span className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => saveItemToLibrary(item, index)}
                    aria-label="Save to my foods"
                    className={`w-9 h-11 flex items-center justify-center ${savedFlash === index ? 'text-success' : 'text-text-muted'}`}
                  >
                    {savedFlash === index ? <CheckIcon size={18} /> : <BookmarkSimpleIcon size={18} />}
                  </button>
                  <button type="button" onClick={() => handleRemove(index)} aria-label={`Remove ${item.name}`} className="w-9 h-11 -mr-2 flex items-center justify-center text-text-muted">
                    <TrashIcon size={18} />
                  </button>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
  });
}

// Latest Haiku for both calls — fast, cheap, sufficient for nutrition estimation.
const HAIKU_ANTHROPIC = latestModel('haiku');
// Haiku now thinks by default, which would use up these small reply limits.
const NO_THINKING = { type: 'disabled' };
const HAIKU_OPENROUTER = latestOpenRouterModel('haiku');
const OPENROUTER_NO_THINKING = { enabled: false };

const CLI_PROXY_URL = 'http://localhost:3141/chat';

function getApiConfig() {
  const settings = JSON.parse(localStorage.getItem('pump-ai-settings') || '{}');
  const provider = settings.provider || 'openrouter';
  if (provider === 'cli') return { provider, apiKey: null };
  const apiKey = provider === 'openrouter' ? settings.openrouterKey : settings.anthropicKey;
  if (!apiKey) throw new Error('API key not configured');
  return { provider, apiKey };
}

// Shared text-only call across providers — returns the raw response text.
async function callTextModel(prompt, { maxTokens = 150 } = {}) {
  const { provider, apiKey } = getApiConfig();

  if (provider === 'cli') {
    const res = await fetch(CLI_PROXY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: prompt }], systemPrompt: '', model: HAIKU_ANTHROPIC }),
    });
    if (!res.ok) throw httpError('CLI proxy error', res.status);
    const data = await res.json();
    return data.content || '';
  } else if (provider === 'openrouter') {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'pump-fitness-app' },
      body: JSON.stringify({ model: HAIKU_OPENROUTER, messages: [{ role: 'user', content: prompt }], max_tokens: maxTokens, reasoning: OPENROUTER_NO_THINKING }),
    });
    if (!res.ok) throw httpError('API request failed', res.status);
    const data = await res.json();
    return data.choices?.[0]?.message?.content || '';
  } else {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: HAIKU_ANTHROPIC, max_tokens: maxTokens, thinking: NO_THINKING, messages: [{ role: 'user', content: prompt }] }),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw httpError(errBody?.error?.message || `API error ${res.status}`, res.status);
    }
    const data = await res.json();
    return textFromContent(data.content);
  }
}

async function estimateItem(description) {
  const prompt = `Estimate calories and macros for: "${description}". Return ONLY valid JSON — no other text: {"name": "clean item name", "calories": 123, "protein": 12, "carbs": 30, "fat": 5}`;
  const raw = await callTextModel(prompt, { maxTokens: 120 });
  return parseSingleItem(raw);
}

// Estimates ONLY the portion quantity (in the food's base unit) from a free-text
// description — macros stay whatever the DB already resolved, never re-guessed.
async function estimatePortionQuantity(food, description) {
  const unitLabel = food.base.unit;
  const prompt = `For the food "${food.name}", measured in ${unitLabel}, the user describes their portion as: "${description}". Estimate the quantity in ${unitLabel} that best matches (a whole food is roughly ${food.base.amount} ${unitLabel}, use that as a reference scale). Return ONLY valid JSON — no other text: {"quantity": 123}`;
  const raw = await callTextModel(prompt, { maxTokens: 40 });
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('Could not read that portion');
  const parsed = JSON.parse(match[0]);
  const quantity = Number(parsed.quantity);
  if (!Number.isFinite(quantity) || quantity <= 0) throw new Error('Could not estimate that portion');
  return quantity;
}

// Identify (don't compute) the food in a photo, so the DB can supply the numbers.
async function identifyPhoto(base64, note) {
  const { provider, apiKey } = getApiConfig();
  if (provider === 'cli') throw Object.assign(new Error("Photos don't work with this AI provider. Choose Anthropic or OpenRouter in Settings."), { photoUnsupported: true });
  const prompt = `Identify the food in this image. The user adds: "${note}".
Return ONLY JSON, no prose:
{"type":"label|packaged|meal",
 "barcode":"digits if a barcode is clearly legible else null",
 "brand":"brand if visible else null",
 "productName":"product or food name",
 "name":"clean food name",
 "servingSize":{"amount":number,"unit":"g|ml|serving"} or null,
 "per100g":{"calories":n,"protein":n,"carbs":n,"fat":n} or null,
 "perServing":{"calories":n,"protein":n,"carbs":n,"fat":n} or null,
 "mealEstimate":{"calories":n,"protein":n,"carbs":n,"fat":n} or null}
Rules: only fill per100g/perServing if a nutrition label is visible — transcribe, do not calculate. Only fill mealEstimate for type:meal, estimating for the stated portion.`;
  const raw = await callVisionModel(prompt, base64, provider, apiKey);
  return parseIdentification(raw);
}

async function callVisionModel(prompt, base64, provider, apiKey) {
  if (provider === 'openrouter') {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'pump-fitness-app' },
      body: JSON.stringify({
        model: HAIKU_OPENROUTER,
        messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: base64 } }] }],
        max_tokens: 300,
        reasoning: OPENROUTER_NO_THINKING,
      }),
    });
    if (!res.ok) throw httpError('API request failed', res.status);
    const data = await res.json();
    return data.choices?.[0]?.message?.content || '';
  }
  const base64Data = base64.split(',')[1];
  const mediaType = base64.match(/data:([^;]+);/)?.[1] || 'image/jpeg';
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({
      model: HAIKU_ANTHROPIC, max_tokens: 500, thinking: NO_THINKING,
      messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image', source: { type: 'base64', media_type: mediaType, data: base64Data } }] }],
    }),
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw httpError(errBody?.error?.message || `API error ${res.status}`, res.status);
  }
  const data = await res.json();
  return textFromContent(data.content);
}

function parseIdentification(content) {
  const match = content.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('Could not read the photo');
  return JSON.parse(match[0]);
}

function parseSingleItem(content) {
  const match = content.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('Could not parse response');
  const parsed = JSON.parse(match[0]);
  if (!parsed.name || parsed.calories === undefined) throw new Error('Invalid response');
  return {
    name: parsed.name,
    calories: parseInt(parsed.calories) || 0,
    protein: parseInt(parsed.protein) || 0,
    carbs: parseInt(parsed.carbs) || 0,
    fat: parseInt(parsed.fat) || 0,
    source: 'ai',
  };
}
