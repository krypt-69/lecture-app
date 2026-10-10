export const generateStudentId = (admissionNumber: string): string => {
  const clean = admissionNumber.replace(/[^A-Z0-9]/gi, '').toUpperCase();
  if (clean.length === 0) return 'UNKNWN';

  // Simple consistent hash using only addition and modulo
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  }

  // Convert to 6 char base-36 string
  const charset = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let result = '';
  let n = hash;
  for (let i = 0; i < 6; i++) {
    result = charset[n % 36] + result;
    n = Math.floor(n / 36);
  }
  return result;
};
