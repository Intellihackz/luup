/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/luuup_session.json`.
 */
export type LuuupSession = {
  address: "2UAVidhvXFxhxLUm7Su2EhyZGzscXXAb5nfgqEPpxfPr";
  metadata: {
    name: "luuupSession";
    version: "0.1.0";
    spec: "0.1.0";
    description: "luuup session/delegate authority program";
  };
  instructions: [
    {
      name: "closeSession";
      discriminator: [68, 114, 178, 140, 222, 38, 248, 211];
      accounts: [
        {
          name: "owner";
          writable: true;
          signer: true;
          relations: ["session"];
        },
        {
          name: "session";
          writable: true;
          pda: {
            seeds: [
              {
                kind: "const";
                value: [115, 101, 115, 115, 105, 111, 110];
              },
              {
                kind: "account";
                path: "owner";
              },
              {
                kind: "account";
                path: "session.sessionPubkey";
                account: "session";
              }
            ];
          };
        }
      ];
      args: [];
    },
    {
      name: "createSession";
      discriminator: [242, 193, 143, 179, 150, 25, 122, 227];
      accounts: [
        {
          name: "owner";
          writable: true;
          signer: true;
        },
        {
          name: "sessionPubkey";
          docs: [
            "The burner session keypair this session authorizes as an SPL",
            "delegate over the owner's own token account. It never signs this",
            "instruction; the owner is the one granting it spending authority.",
            "delegate authority, never read or written as account data."
          ];
        },
        {
          name: "session";
          writable: true;
          pda: {
            seeds: [
              {
                kind: "const";
                value: [115, 101, 115, 115, 105, 111, 110];
              },
              {
                kind: "account";
                path: "owner";
              },
              {
                kind: "account";
                path: "sessionPubkey";
              }
            ];
          };
        },
        {
          name: "mint";
        },
        {
          name: "ownerTokenAccount";
          writable: true;
          pda: {
            seeds: [
              {
                kind: "account";
                path: "owner";
              },
              {
                kind: "const";
                value: [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ];
              },
              {
                kind: "account";
                path: "mint";
              }
            ];
            program: {
              kind: "const";
              value: [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ];
            };
          };
        },
        {
          name: "tokenProgram";
          address: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
        },
        {
          name: "systemProgram";
          address: "11111111111111111111111111111111";
        }
      ];
      args: [
        {
          name: "allowedActions";
          type: "u8";
        },
        {
          name: "expiry";
          type: "i64";
        },
        {
          name: "budget";
          type: "u64";
        }
      ];
    },
    {
      name: "revokeSession";
      discriminator: [86, 92, 198, 120, 144, 2, 7, 194];
      accounts: [
        {
          name: "owner";
          signer: true;
          relations: ["session"];
        },
        {
          name: "session";
          writable: true;
          pda: {
            seeds: [
              {
                kind: "const";
                value: [115, 101, 115, 115, 105, 111, 110];
              },
              {
                kind: "account";
                path: "owner";
              },
              {
                kind: "account";
                path: "session.sessionPubkey";
                account: "session";
              }
            ];
          };
        },
        {
          name: "ownerTokenAccount";
          writable: true;
        },
        {
          name: "tokenProgram";
          address: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
        }
      ];
      args: [];
    }
  ];
  accounts: [
    {
      name: "session";
      discriminator: [243, 81, 72, 115, 214, 188, 72, 144];
    }
  ];
  errors: [
    {
      code: 6000;
      name: "unauthorized";
      msg: "Only the session owner can perform this action.";
    },
    {
      code: 6001;
      name: "alreadyRevoked";
      msg: "Session has already been revoked.";
    },
    {
      code: 6002;
      name: "notRevoked";
      msg: "Session must be revoked before it can be closed.";
    }
  ];
  types: [
    {
      name: "session";
      docs: [
        "Authorization record for a session (burner) key that luuup's keeper is",
        "allowed to sign actions with on the owner's behalf. The session key is",
        "also the SPL delegate on the owner's own token account, approved for up",
        "to `budget` — funds stay in the owner's wallet and the keeper pulls only",
        "what a single execution needs, when it needs it. This account never",
        "holds funds itself."
      ];
      type: {
        kind: "struct";
        fields: [
          {
            name: "owner";
            type: "pubkey";
          },
          {
            name: "sessionPubkey";
            type: "pubkey";
          },
          {
            name: "allowedActions";
            type: "u8";
          },
          {
            name: "expiry";
            type: "i64";
          },
          {
            name: "revoked";
            type: "bool";
          },
          {
            name: "budget";
            type: "u64";
          },
          {
            name: "bump";
            type: "u8";
          }
        ];
      };
    }
  ];
  constants: [
    {
      name: "sessionSeed";
      type: "bytes";
      value: "[115, 101, 115, 115, 105, 111, 110]";
    }
  ];
};
