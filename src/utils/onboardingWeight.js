export const ONBOARDING_WEIGHT_LIMITS = { min: 20, max: 500 };

export function parseOnboardingWeight(value) {
  const text = String(value ?? "").trim();
  if (!/^\d+(?:[.,]\d+)?$/.test(text)) return null;

  const weight = Number(text.replace(",", "."));
  const { min, max } = ONBOARDING_WEIGHT_LIMITS;
  return weight >= min && weight <= max ? weight : null;
}

export const ONBOARDING_HEIGHT_LIMITS = { min: 80, max: 250 };

export function parseOnboardingHeight(value) {
  const height = Number(value);
  const { min, max } = ONBOARDING_HEIGHT_LIMITS;
  return height >= min && height <= max ? height : null;
}

export function calculateOnboardingBmi(heightCm, weightKg) {
  const height = parseOnboardingHeight(heightCm);
  const weight = parseOnboardingWeight(weightKg);
  return height === null || weight === null ? null : weight / (height / 100) ** 2;
}
