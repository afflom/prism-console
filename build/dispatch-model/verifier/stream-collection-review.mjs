// Independent review of the 8 model-driven APP_STREAM_TYPES callbacks on
// combined-browser (72effce9) and its stream-collection lineage (2a91b5da,
// a5a8da0e, 8360bb8d, 72effce9, 1550aa33). Routing (read), normalization
// (normalizeTypedItem and its inner callback), and request lifetime/placement
// (subscribeSource, check, keep) remain explicitly open.
export const reviewedStreamCollection=[
 ['APP_STREAM_TYPES','extractStreamEntities','8b08e8253c7a08ced8cb53c1ea2fb76d63fd01d82e91f0c173016cc229f68f7f','generic-interpreter',['extractStreamEntities']],
 ['APP_STREAM_TYPES','(anonymous)','8b94add8dfcb19cb571dae7578b7a032a520f7646cc508e78f015db5f373fa87','generic-interpreter',['extractStreamEntities']],
 ['APP_STREAM_TYPES','(anonymous)','2356dc367b31da0d6a839eddecc2df2fa7b3ac2b7fd7bdac13bfe83dcc0a6850','generic-interpreter',['extractStreamEntities']],
 ['APP_STREAM_TYPES','(anonymous)','f09af842282c7d24a20da9cfb006af12aae291ce7eb51cf8c87dcef4ff343601','generic-interpreter',['extractStreamEntities']],
 ['APP_STREAM_TYPES','(anonymous)','0e978bcaf5f3a19e27317568883d245236cc9b4fd087b414b5491824c288b74d','generic-interpreter',['extractStreamEntities']],
 ['APP_STREAM_TYPES','(anonymous)','f89679c9b62a11a190ac9bf614af34478b5754fdb07447faaf8d42ae4d1ad25c','generic-interpreter',['subscribeSource']],
 ['APP_STREAM_TYPES','store','14c110b8ac4e737da9ef8aee56c315bdf2b0edf6cda246344a57fa842e55d409','generic-storage',['subscribeSource']],
 ['APP_STREAM_TYPES','tell','e179881ab127c2d490078be2d4d3af6e20b6efa30fb7b7aec0f1dd06ffd2c05c','generic-display',['subscribeSource']]
];

export const openStreamCollection=[
 ['APP_STREAM_TYPES','normalizeTypedItem','248b5ab14d3fbea58f27da3b33346b89dd8ca1d38bee70422f623cce2b54ea53'],
 ['APP_STREAM_TYPES','(anonymous)','fc9b2ae2117a09483fcda21a4847e5342fcab96f67f3455d38965b29da5ccd06'],
 ['APP_STREAM_TYPES','subscribeSource','33ea660480eec5c5448cf9b9f6cf47a2485a1b75b1e27696e96eab607f49cab1'],
 ['APP_STREAM_TYPES','read','b9a75a9e074e42f1b0991ba4a99c3a4ec9f680fb8d63cafd412fefeda6b6ca04'],
 ['APP_STREAM_TYPES','check','f479d2ee766eac6f148e8cc1fcb68fafccab0c894fb67bcdb4e7f6d5c44e13df'],
 ['APP_STREAM_TYPES','keep','a9ac173ef188031c4db41fd0121b3a02942c164cc871bc0af1d4a151b6b38a6c']
];

// In the routed owner, c is the response and e is the extracted record.
// Only the filter and notification change their captured variable.
export const routedStreamCollection=[
 ...reviewedStreamCollection.slice(0,5),
 ['APP_STREAM_TYPES','(anonymous)','0b3081a054aa8763f9ba11ae5fd22a94a155e89410e33ddcad943164fafe11ff','generic-interpreter',['subscribeSource']],
 reviewedStreamCollection[6],
 ['APP_STREAM_TYPES','tell','4e2fd3b8e5a9e5904def10e6e504c8f9d9f8df9fdb02be1a0bc2703bb10f003f','generic-display',['subscribeSource']]
];
