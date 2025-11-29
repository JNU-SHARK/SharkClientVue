const protobuf = require('protobufjs');
const path = require('path');
const protoPath = path.join(__dirname, '..', 'src', 'main', 'proto', 'messages.proto');

(async () => {
  try {
    const root = await protobuf.load(protoPath);
    console.log('[proto_test] Loaded root.');
    const keys = Object.keys(root.nested || {});
    console.log('[proto_test] Top-level types:', keys.slice(0, 30));
    const namesToCheck = [
      'RemoteControl',
      'MapClickInfoNotify',
      'GameStatus',
      'RobotDynamicStatus',
      'RobotPosition'
    ];

    for (const n of namesToCheck) {
      try {
        const t = root.lookupType(n);
        console.log(`[proto_test] Found type: ${n} -> ${t ? 'OK' : 'NOT FOUND'}`);
      } catch (err) {
        console.log(`[proto_test] Type not found or lookup error: ${n}`, err.message);
      }
    }
  } catch (err) {
    console.error('[proto_test] Proto load error:', err.message);
  }
})();
