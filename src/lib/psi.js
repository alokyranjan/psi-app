import prisma from './prisma';

const PSI_API_KEY = process.env.PSI_API_KEY || 'YOUR_API_KEY_HERE'; // It's best to use an environment variable for this
const PSI_API_ENDPOINT = 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed';

// Configuration for PSI API requests
const PSI_CONFIG = {
  timeout: 90000, // 90 second timeout for PSI API requests
  maxRetries: 2,  // Additional retries at the API level
};

// A helper function to extract a specific metric from the PSI response
function getMetric(audits, metricName) {
  const metric = audits?.[metricName];
  return metric?.numericValue || 0;
}

/**
 * Fetches PageSpeed Insights for a given URL with enhanced error handling.
 * @param {string} urlToTest The URL to run PSI against.
 * @returns {object} A structured object with key metrics and the full audits object.
 */
export async function fetchPsiApi(urlToTest) {
  // Ensure the URL has a protocol, defaulting to https.
  let fullUrl = urlToTest;
  if (!/^https?:\/\//i.test(fullUrl)) {
    fullUrl = `https://${fullUrl}/searchnew.aspx`;
  }

  const url = `${PSI_API_ENDPOINT}?url=${encodeURIComponent(fullUrl)}&key=${PSI_API_KEY}&category=performance&strategy=desktop`;
  
  let lastError;
  
  for (let attempt = 1; attempt <= PSI_CONFIG.maxRetries; attempt++) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), PSI_CONFIG.timeout);
      
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'PSI-Dashboard/1.0',
        },
      });
      
      clearTimeout(timeoutId);
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const errorMessage = errorData.error?.message || `HTTP ${response.status}`;
        throw new Error(`PSI API error: ${errorMessage}`);
      }

      const data = await response.json();
      
      // Validate response structure
      if (!data.lighthouseResult) {
        throw new Error('Invalid PSI response: missing lighthouseResult');
      }
      
      const audits = data.lighthouseResult?.audits;

      return {
        performanceScore: data.lighthouseResult?.categories?.performance?.score * 100 || 0,
        speedIndex: getMetric(audits, 'speed-index'),
        largestContentfulPaint: getMetric(audits, 'largest-contentful-paint'),
        cumulativeLayoutShift: getMetric(audits, 'cumulative-layout-shift'),
        totalBlockingTime: getMetric(audits, 'total-blocking-time'),
        auditsJson: audits || {},
      };
      
    } catch (error) {
      lastError = error;
      console.error(`PSI API attempt ${attempt}/${PSI_CONFIG.maxRetries} failed for ${fullUrl}:`, error.message);
      
      // If this is an abort error (timeout), don't retry
      if (error.name === 'AbortError') {
        throw new Error(`PSI API timeout after ${PSI_CONFIG.timeout}ms for ${fullUrl}`);
      }
      
      // If this isn't the last attempt, wait a bit before retrying
      if (attempt < PSI_CONFIG.maxRetries) {
        await new Promise(resolve => setTimeout(resolve, 1000 * attempt)); // Exponential backoff
      }
    }
  }
  
  throw lastError || new Error(`Failed to fetch PSI data for ${fullUrl} after ${PSI_CONFIG.maxRetries} attempts`);
} 