// utils/co2e.js
// ----------------------------------------------------
// Tiny helper that does the actual "how much CO2 did this
// use?" math. Keeping it in one place means every route
// calculates emissions the exact same way - no surprises.
//
// Formula: emissions (kgCO2e) = energy used (kWh) x emission factor (kgCO2e/kWh)
// ----------------------------------------------------

function calculateCO2e(value, emissionFactor) {
  const v = Number(value) || 0;
  const ef = Number(emissionFactor) || 0;
  return Math.round(v * ef * 1000) / 1000; // round to 3 decimal places
}

module.exports = { calculateCO2e };
