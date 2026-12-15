// GERADO por dev/scripts/gen-fixtures.ts a partir do substituto em Node. Não edite à mão.
export const SINGLE_PARITY = [
  {
    "id": "7d",
    "calls": 5,
    "sessions": 2,
    "costUsd": 0.16032,
    "ratings": {
      "spend": {
        "rating": "unrated",
        "headlines": [
          {
            "id": "spend.unrated-few",
            "values": {}
          }
        ],
        "findings": []
      },
      "performance": {
        "rating": "unrated",
        "headlines": [
          {
            "id": "performance.unrated",
            "values": {}
          },
          {
            "id": "performance.multi-day",
            "values": {
              "sessions": 1,
              "tokens": 161000
            }
          }
        ],
        "findings": []
      },
      "safety": {
        "rating": "yellow",
        "headlines": [
          {
            "id": "safety.no-guards",
            "values": {}
          }
        ],
        "findings": [
          "no-guards"
        ]
      }
    },
    "actions": [
      {
        "n": 1,
        "id": "ask-before-push-and-delete",
        "pillar": "safety",
        "scope": "claude-code",
        "risk": "low",
        "gain": null,
        "values": {
          "guards": 0
        },
        "following": false
      },
      {
        "n": 2,
        "id": "one-task-per-conversation",
        "pillar": "spend",
        "scope": "claude-code",
        "risk": "low",
        "gain": {
          "kind": "at-least",
          "pct": 0.7
        },
        "values": {
          "pct": 18,
          "sessions": 1,
          "tokens": 161000
        },
        "following": false
      }
    ]
  },
  {
    "id": "30d",
    "calls": 5,
    "sessions": 2,
    "costUsd": 0.16032,
    "ratings": {
      "spend": {
        "rating": "unrated",
        "headlines": [
          {
            "id": "spend.unrated-few",
            "values": {}
          }
        ],
        "findings": []
      },
      "performance": {
        "rating": "unrated",
        "headlines": [
          {
            "id": "performance.unrated",
            "values": {}
          },
          {
            "id": "performance.multi-day",
            "values": {
              "sessions": 1,
              "tokens": 161000
            }
          }
        ],
        "findings": []
      },
      "safety": {
        "rating": "yellow",
        "headlines": [
          {
            "id": "safety.no-guards",
            "values": {}
          }
        ],
        "findings": [
          "no-guards"
        ]
      }
    },
    "actions": [
      {
        "n": 1,
        "id": "ask-before-push-and-delete",
        "pillar": "safety",
        "scope": "claude-code",
        "risk": "low",
        "gain": null,
        "values": {
          "guards": 0
        },
        "following": false
      },
      {
        "n": 2,
        "id": "one-task-per-conversation",
        "pillar": "spend",
        "scope": "claude-code",
        "risk": "low",
        "gain": {
          "kind": "at-least",
          "pct": 0.7
        },
        "values": {
          "pct": 18,
          "sessions": 1,
          "tokens": 161000
        },
        "following": false
      }
    ]
  }
];
