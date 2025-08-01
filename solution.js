const fs = require('fs');
const path = require('path');

// --- BigInt-Native Helpers ---

/**
 * Parses a string in a given base directly to a BigInt, avoiding the limitations
 * of the standard `parseInt` function which uses floating-point numbers.
 * @param {string} stringValue The string to parse (e.g., "aed70").
 * @param {number} base The base of the number (e.g., 16).
 * @returns {BigInt}
 */
function parseBigInt(stringValue, base) {
    const bigBase = BigInt(base);
    let result = 0n;
    const digits = '0123456789abcdefghijklmnopqrstuvwxyz';

    for (let i = 0; i < stringValue.length; i++) {
        const char = stringValue[i].toLowerCase();
        const digitValue = digits.indexOf(char);

        if (digitValue === -1 || digitValue >= base) {
            throw new Error(`Invalid character '${stringValue[i]}' for base ${base}`);
        }
        result = result * bigBase + BigInt(digitValue);
    }
    return result;
}


/**
 * Calculates the Greatest Common Divisor (GCD) of two BigInts.
 * @param {BigInt} a
 * @param {BigInt} b
 * @returns {BigInt}
 */
function gcdBigInt(a, b) {
    // Ensure inputs are positive for the algorithm
    a = a > 0n ? a : -a;
    b = b > 0n ? b : -b;
    while (b) {
        [a, b] = [b, a % b];
    }
    return a;
}

/**
 * Represents a fraction using BigInts for arbitrary precision.
 */
class Fraction {
    constructor(num, den = 1n) {
        this.num = BigInt(num);
        this.den = BigInt(den);
        this.reduce();
    }

    reduce() {
        if (this.den === 0n) {
            throw new Error("Denominator cannot be zero.");
        }
        const commonDivisor = gcdBigInt(this.num, this.den);
        this.num /= commonDivisor;
        this.den /= commonDivisor;

        if (this.den < 0n) {
            this.num = -this.num;
            this.den = -this.den;
        }
    }

    multiply(other) {
        return new Fraction(this.num * other.num, this.den * other.den);
    }

    add(other) {
        const newNum = this.num * other.den + other.num * this.den;
        const newDen = this.den * other.den;
        return new Fraction(newNum, newDen);
    }
}

// --- Main Shamir's Algorithm Logic ---

/**
 * Parses the input data, using the custom BigInt parser for y-values.
 * @param {object} data - The raw JSON data.
 * @returns {{k: number, points: Array<{x: BigInt, y: BigInt}>}}
 */
function parseAndDecode(data) {
    if (!data || !data.keys || typeof data.keys.k !== 'number') {
        throw new Error("Invalid input format: 'keys.k' is missing or not a number.");
    }
    const k = data.keys.k;
    const points = [];
    const shareKeys = Object.keys(data).filter(key => key !== 'keys');

    if (shareKeys.length < k) {
        throw new Error(`Insufficient shares. Required ${k}, but only found ${shareKeys.length}.`);
    }

    for (let i = 0; i < k; i++) {
        const xStr = shareKeys[i];
        const share = data[xStr];

        const x = BigInt(xStr);
        // Use the custom BigInt parser to avoid precision loss
        const y = parseBigInt(share.value, parseInt(share.base, 10));

        points.push({ x, y });
    }
    return { k, points };
}

/**
 * Calculates the secret using Lagrange Interpolation with BigInt fraction arithmetic.
 * @param {number} k - The threshold number of points.
 * @param {Array<{x: BigInt, y: BigInt}>} points - The array of decoded points.
 * @returns {BigInt} The calculated secret.
 */
function findSecret(k, points) {
    let secretFraction = new Fraction(0n);

    for (let j = 0; j < k; j++) {
        const { x: xj, y: yj } = points[j];
        let lagrangeBasis = new Fraction(1n);

        for (let i = 0; i < k; i++) {
            if (i === j) continue;
            const { x: xi } = points[i];

            // L_j(0) = product( -x_i / (x_j - x_i) ) = product( x_i / (x_i - x_j) )
            const term = new Fraction(xi, xi - xj);
            lagrangeBasis = lagrangeBasis.multiply(term);
        }

        const yFraction = new Fraction(yj);
        const termToAdd = lagrangeBasis.multiply(yFraction);
        secretFraction = secretFraction.add(termToAdd);
    }

    if (secretFraction.den !== 1n) {
        // This should not happen with valid Shamir's secret sharing inputs
        throw new Error("Could not resolve to an integer secret. The denominator is not 1.");
    }

    return secretFraction.num;
}

/**
 * Main execution function.
 */
function main() {
    try {
        const inputFile = process.argv[2] || 'input.json';
        if (!fs.existsSync(inputFile)) {
            throw new Error(`Input file not found at '${inputFile}'.`);
        }

        const rawData = fs.readFileSync(inputFile, 'utf8');
        const inputData = JSON.parse(rawData);

        const { k, points } = parseAndDecode(inputData);
        const secret = findSecret(k, points);
        console.log(`${secret.toString()}`);

    } catch (error) {
        console.error("❌ An error occurred:");
        console.error(error.message);
        process.exit(1);
    }
}

main();
