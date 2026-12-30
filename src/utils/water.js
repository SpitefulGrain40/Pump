export const DEFAULT_WATER_LITRES = 3;

export const litres = (drinks) => drinks.reduce((sum, ml) => sum + ml, 0) / 1000;

export const waterGoal = (profile) => (profile?.waterTarget > 0 ? profile.waterTarget : DEFAULT_WATER_LITRES);
