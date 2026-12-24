// Independent host-site & policy-boundary review of browserSamples
// (26 open callbacks on e78f20a3 and 51a56416). Clears 17 strictly pure
// nested lookup, canonical-digest, projection, and JSON-parse closures inside
// intentFaults, applyIntentFaults, and runInPrismTestnet (352 -> 335 open on
// e78f20a3) and keeps 9 application probe/orchestration callbacks open.
//   [entry, name, sha256, category, [enclosingOwner]]
export const reviewedProbeHelpers=Object.freeze([
 ['browserSamples','h','84576145c38d426a9a22309fd7601d48062a86a0b92163cefa5982380313b07e','generic-crypto',['intentFaults']],
 ['browserSamples','(anonymous)','9dd7d40a908b56281805ae1339bbb1d30f1dac5e23bd9842c6296b2b0c9befd8','generic-host',['intentFaults']],
 ['browserSamples','(anonymous)','f2f740b3b28c32ff08d3de378b9ced2e849261be37d1d92a538035b3727b3afd','generic-host',['intentFaults']],
 ['browserSamples','(anonymous)','30dbaa3b2558f0b150cd022fc3444eea7bf3e27192c12e506f2d3f3567b29123','generic-host',['intentFaults']],
 ['browserSamples','(anonymous)','49ac0d139d8afa3c48754941b6fd8e8a1c4b455453130fc19101dd78f083b2c5','generic-host',['intentFaults']],
 ['browserSamples','(anonymous)','5186b757abb1d231eb719f3aeeb3b427ddcbd1281668c3b6685fa2221536b2b0','generic-host',['intentFaults']],
 ['browserSamples','(anonymous)','abd42ba11554b417fd4525bda48777b835b0ccce0850a68f5fb58024882b63ea','generic-interpreter',['applyIntentFaults']],
 ['browserSamples','(anonymous)','0d6d702d01e371059106bd3055c6ef65450a34e99f003623a118dda0c2cb7a1a','generic-host',['applyIntentFaults']],
 ['browserSamples','(anonymous)','427f46d91b62c5068c23e323999d749e6d7e443f3e4ee8755154bc36b041115f','generic-host',['applyIntentFaults']],
 ['browserSamples','(anonymous)','0c8930d3d5d2c4fb6b54e625dfca5171d7d710597648a965e813faae15cab047','generic-host',['applyIntentFaults']],
 ['browserSamples','(anonymous)','29479d2fd86a11f585d26c1a5382c0508716a2043ddb4caf915303f23cebf0eb','generic-host',['applyIntentFaults']],
 ['browserSamples','(anonymous)','67387e46f04510e99f75653614a363ff91f007e02be6a673c7fb1e5e3f01ca7a','generic-host',['applyIntentFaults']],
 ['browserSamples','(anonymous)','38e14af749b7d29f0c03c3c533dc96530d51411925561e05fced639ef27bd11c','generic-display',['applyIntentFaults']],
 ['browserSamples','(anonymous)','efff043c15060f3db244c87b41271003a3be15a7e63abd8c86028e478b5eb4f7','generic-transport',['runInPrismTestnet']],
 ['browserSamples','g','f2dc888e5950ed4a3feb04707c02525b0f1957fb88c474846277f209b44ef9da','generic-host',['runInPrismTestnet']],
 ['browserSamples','(anonymous)','3d0c975e08e16e1c0872119683203d23f91aefed8921f605efcd2a1964b4efe2','generic-host',['runInPrismTestnet']],
 ['browserSamples','(anonymous)','228d0070b86d3e837f0b90fb74cd69929133cde9b0cea3972f75601f319df08d','generic-host',['runInPrismTestnet']],
]);

// Exact 9 callbacks in browserSamples kept open (inventory order).
export const openProbeHelpers=Object.freeze([
 ['browserSamples','trial','e965c1709bbfeb94431a765fe455e1d8ac2314ebd484f5504d24cd87e8f99a73'],
 ['browserSamples','stream','d8ea90c2d88b6924b7b77b8a4cf7e286b215ed3b8415c71bdd2fe3e7f7d3a7af'],
 ['browserSamples','compile','8d198a6bbca0074d1c2730a76e7c5e66689fc099942d81d1e4b41ceb0b328c94'],
 ['browserSamples','peer','0ddb72cd0bea1c7ccff3a8e8bf2b313bee91b707fe80663e4adf94ec2ff754ba'],
 ['browserSamples','open','ead07515003555ce377bd4636922f2b895c34dbb73438f8db222c7eb260a97ee'],
 ['browserSamples','form','4dae0ab590a15cceedcb26a92d8ce8df7307321586401c2416df43d64562f68d'],
 ['browserSamples','intentFaults','4aa551e8d26638e3ea4f60560e33a8842dfd6883c9b7b8b45c1a80fa3e2954c3'],
 ['browserSamples','applyIntentFaults','595e1adcd9c76ae07a6726f95b375bcac14b9c06e5d9bf6d898a52dba3561f89'],
 ['browserSamples','runInPrismTestnet','0d4d58ebfe744653be70912ba064d336612fc4340d8b2c60c9336a1c2a0b135f'],
]);
