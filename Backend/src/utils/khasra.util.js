/**
 * ============================================================================
 * MODULE: khasra.util.js
 * DIRECTORY: Backend/src/utils/khasra.util.js
 *
 * DESCRIPTION:
 *   Domain utility for Land Revenue Khasra mathematics and cadastral subdivision
 *   (Bataankan). Handles automated numbering for land parcels when partial tracts
 *   are transferred from a seller to a buyer.
 *
 * WORKFLOW ROLE:
 *   Phase 4 Registrar Sub-Division (per Excalidraw Workflow Diagram):
 *   When the Registrar approves a partial parcel transfer (e.g. 2 Bigha out of
 *   20 Bigha on Khasra 125), this module computes child Khasra 125/1 for the Buyer
 *   and retains 18 Bigha on parent Khasra 125 for the Seller.
 *
 * FUNCTIONS:
 *   - generateNextSubdivisionKhasra(parentKhasra, existingChildKhasras)
 *   - calculateRemainingArea(parentArea, transferArea)
 *   - validateChaturSeema(chaturSeema)
 *
 * REVENUE RULES:
 *   - Full transfer: retains original Khasra number.
 *   - Partial transfer: generates parent/1, parent/2, parent/3 sequentially.
 *   - Chatur Seema: requires 4 directional boundary descriptions (North, South, East, West).
 * ============================================================================
 */

/**
 * Generates the next sequential subdivision Khasra number (Bataankan).
 * E.g., given parent "125" and children ["125/1", "125/2"], generates "125/3".
 * If no children exist yet, generates "125/1".
 *
 * @param {string} parentKhasra - Base Khasra number (e.g. "125")
 * @param {string[]} [existingChildKhasras=[]] - List of existing child Khasra strings
 * @returns {string} - Newly computed child Khasra string (e.g. "125/1")
 */
function generateNextSubdivisionKhasra(parentKhasra, existingChildKhasras = []) {
  if (!parentKhasra || typeof parentKhasra !== "string") {
    throw new Error("Invalid parent Khasra: must be a non-empty string");
  }

  const cleanParent = parentKhasra.trim();
  const escapedParent = cleanParent.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`^${escapedParent}\\/(\\d+)$`);

  let maxIndex = 0;

  for (const child of existingChildKhasras) {
    if (typeof child === "string") {
      const match = child.trim().match(regex);
      if (match) {
        const index = parseInt(match[1], 10);
        if (index > maxIndex) {
          maxIndex = index;
        }
      }
    }
  }

  const nextIndex = maxIndex + 1;
  return `${cleanParent}/${nextIndex}`;
}

/**
 * Calculates remaining area for the seller following a partial transfer.
 *
 * @param {number|string} parentTotalArea - Original total area (Bigha or Sq.Ft)
 * @param {number|string} transferArea - Area sold to the buyer
 * @returns {number} - Remaining area rounded to 4 decimal places
 */
function calculateRemainingArea(parentTotalArea, transferArea) {
  const total = parseFloat(parentTotalArea);
  const transferred = parseFloat(transferArea);

  if (isNaN(total) || isNaN(transferred)) {
    throw new Error("Invalid area: both parentTotalArea and transferArea must be numeric");
  }

  if (transferred <= 0) {
    throw new Error("Transfer area must be greater than zero");
  }

  if (transferred >= total) {
    throw new Error(`Transfer area (${transferred}) cannot equal or exceed total area (${total}) in a partial transfer.`);
  }

  const remaining = total - transferred;
  return parseFloat(remaining.toFixed(4));
}

/**
 * Validates the four geographic boundaries (Chatur Seema: North, South, East, West).
 *
 * @param {object} chaturSeema - Boundary object { north, south, east, west }
 * @returns {{isValid: boolean, missing: string[]}}
 */
function validateChaturSeema(chaturSeema) {
  if (!chaturSeema || typeof chaturSeema !== "object") {
    return { isValid: false, missing: ["north", "south", "east", "west"] };
  }

  const requiredDirections = ["north", "south", "east", "west"];
  const missing = [];

  for (const dir of requiredDirections) {
    const value = chaturSeema[dir];
    if (!value || typeof value !== "string" || value.trim().length === 0) {
      missing.push(dir);
    }
  }

  return {
    isValid: missing.length === 0,
    missing,
  };
}

module.exports = {
  generateNextSubdivisionKhasra,
  calculateRemainingArea,
  validateChaturSeema,
};
