const dns = require('node:dns/promises');
const net = require('node:net');
const dnsCallback = require('node:dns');

const blockedV4 = new net.BlockList();
[
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
].forEach(([address, prefix]) => blockedV4.addSubnet(address, prefix, 'ipv4'));
blockedV4.addAddress('168.63.129.16', 'ipv4');

const globalV6 = new net.BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');

const blockedV6 = new net.BlockList();
[
  ['2001::', 23],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['3fff::', 20],
].forEach(([address, prefix]) => blockedV6.addSubnet(address, prefix, 'ipv6'));

class UnsafeUrlError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UnsafeUrlError';
    this.statusCode = 400;
  }
}

function isBlockedAddress(address) {
  const version = net.isIP(address);
  if (version === 4) return blockedV4.check(address, 'ipv4');
  if (version === 6) {
    return !globalV6.check(address, 'ipv6') || blockedV6.check(address, 'ipv6');
  }
  return true;
}

function isAllowlisted(host) {
  return (process.env.ALLOWED_PRIVATE_HOSTS || '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)
    .includes(host);
}

async function validateDestinationUrl(input, lookup = dns.lookup) {
  let url;
  try {
    url = new URL(input);
  } catch {
    throw new UnsafeUrlError('URL is not valid');
  }

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new UnsafeUrlError('Only http and https URLs are allowed');
  }
  if (url.username || url.password) {
    throw new UnsafeUrlError('URL must not contain credentials');
  }
  if (isAllowlisted(url.host)) return url.href;

  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  let addresses;
  if (net.isIP(hostname)) {
    addresses = [hostname];
  } else {
    try {
      const records = await lookup(hostname, { all: true });
      addresses = records.map((record) => record.address);
    } catch {
      throw new UnsafeUrlError('Hostname could not be resolved');
    }
  }

  if (addresses.length === 0 || addresses.some(isBlockedAddress)) {
    throw new UnsafeUrlError('URL points to a private or reserved address');
  }
  return url.href;
}

// Used when the request connects, so a DNS change after registration is still caught
function safeLookup(hostname, options, callback) {
  dnsCallback.lookup(hostname, { ...options, all: true }, (err, records) => {
    if (err) return callback(err);
    if (records.some((record) => isBlockedAddress(record.address))) {
      return callback(new UnsafeUrlError('URL points to a private or reserved address'));
    }
    if (options.all) return callback(null, records);
    callback(null, records[0].address, records[0].family);
  });
}

module.exports = {
  validateDestinationUrl,
  isBlockedAddress,
  isAllowlisted,
  safeLookup,
  UnsafeUrlError,
};