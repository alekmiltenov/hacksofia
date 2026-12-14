// Example data used when no backend is configured (VITE_API_URL empty).
// It uses the prototype's field names; adapters.js turns it into the same UI shapes as the real backend's JSON.
// displayRole is a made-up job title for the example people; real profiles only have skills.

import { EVENT } from '../config.js';
import { ApiError } from './client.js';

const wait = (ms = 150) => new Promise((resolve) => setTimeout(resolve, ms));
const copy = (value) => JSON.parse(JSON.stringify(value));
const notFound = (what) => new ApiError(404, 'not_found', `${what} not found.`);

const teams = [
  {
    "id": "nullptr",
    "name": "Null Pointers",
    "track": "Fintech",
    "pitch": "Project description.",
    "stack": [
      "Go",
      "React",
      "PostgreSQL",
      "Payments API"
    ],
    "members": [
      {
        "id": "ivana",
        "name": "Ivana Petrova",
        "displayRole": "Backend"
      },
      {
        "id": "georgi",
        "name": "Georgi Dimitrov",
        "displayRole": "Frontend"
      },
      {
        "id": "mila",
        "name": "Mila Koleva",
        "displayRole": "Product design"
      },
      {
        "id": "nikolay",
        "name": "Nikolay Todorov",
        "displayRole": "ML engineer"
      }
    ],
    "openRoles": []
  },
  {
    "id": "rakia",
    "name": "Rakia Overflow",
    "track": "AI",
    "pitch": "Project description.",
    "stack": [
      "Python",
      "LLMs",
      "FastAPI"
    ],
    "members": [
      {
        "id": "teodora",
        "name": "Teodora Ivanova",
        "displayRole": "ML"
      },
      {
        "id": "stefan",
        "name": "Stefan Georgiev",
        "displayRole": "Backend"
      },
      {
        "id": "aleks",
        "name": "Aleksandar Nikolov",
        "displayRole": "Data"
      }
    ],
    "openRoles": [
      "Frontend"
    ]
  },
  {
    "id": "tram5",
    "name": "Tram 5",
    "track": "Civic tech",
    "pitch": "Project description.",
    "stack": [
      "React Native",
      "Node",
      "Open data"
    ],
    "members": [
      {
        "id": "viktoria",
        "name": "Viktoria Stoyanova",
        "displayRole": "Frontend"
      },
      {
        "id": "boris",
        "name": "Boris Angelov",
        "displayRole": "Backend"
      },
      {
        "id": "elena",
        "name": "Elena Marinova",
        "displayRole": "PM"
      }
    ],
    "openRoles": [
      "Designer"
    ]
  },
  {
    "id": "vitosha",
    "name": "Vitosha Labs",
    "track": "Open",
    "pitch": "Project description.",
    "stack": [
      "ESP32",
      "MQTT",
      "Svelte"
    ],
    "members": [
      {
        "id": "dimitar",
        "name": "Dimitar Kostov",
        "displayRole": "Hardware"
      },
      {
        "id": "kalina",
        "name": "Kalina Hristova",
        "displayRole": "Frontend"
      },
      {
        "id": "petar",
        "name": "Petar Iliev",
        "displayRole": "Backend"
      },
      {
        "id": "yana",
        "name": "Yana Pavlova",
        "displayRole": "Design"
      }
    ],
    "openRoles": []
  },
  {
    "id": "sofstack",
    "name": "Sofia Stack",
    "track": "Fintech",
    "pitch": "Project description.",
    "stack": [
      "Next.js",
      "Prisma",
      "Payments API"
    ],
    "members": [
      {
        "id": "radost",
        "name": "Radost Yordanova",
        "displayRole": "Full-stack"
      },
      {
        "id": "martin",
        "name": "Martin Vasilev",
        "displayRole": "Backend"
      }
    ],
    "openRoles": [
      "Frontend",
      "Designer"
    ]
  },
  {
    "id": "cherni",
    "name": "Cherni Vrah",
    "track": "AI",
    "pitch": "Project description.",
    "stack": [
      "Vision models",
      "Python",
      "Kubernetes"
    ],
    "members": [
      {
        "id": "hristo",
        "name": "Hristo Popov",
        "displayRole": "ML"
      },
      {
        "id": "simona",
        "name": "Simona Atanasova",
        "displayRole": "Data"
      },
      {
        "id": "ivo",
        "name": "Ivo Kirov",
        "displayRole": "Backend"
      },
      {
        "id": "desi",
        "name": "Desislava Raykova",
        "displayRole": "Design"
      },
      {
        "id": "plamen",
        "name": "Plamen Stoev",
        "displayRole": "DevOps"
      }
    ],
    "openRoles": []
  }
];

const people = [
  {
    "id": "ivana",
    "name": "Ivana Petrova",
    "displayRole": "Backend",
    "handle": "ivana.dev",
    "bio": "Short bio.",
    "skills": [
      "Go",
      "PostgreSQL",
      "APIs",
      "Docker"
    ],
    "teamId": "nullptr"
  },
  {
    "id": "georgi",
    "name": "Georgi Dimitrov",
    "displayRole": "Frontend",
    "handle": "georgi.dev",
    "bio": "Short bio.",
    "skills": [
      "React",
      "TypeScript",
      "CSS",
      "Animation"
    ],
    "teamId": "nullptr"
  },
  {
    "id": "mila",
    "name": "Mila Koleva",
    "displayRole": "Product design",
    "handle": "mila.dev",
    "bio": "Short bio.",
    "skills": [
      "Figma",
      "Prototyping",
      "User research"
    ],
    "teamId": "nullptr"
  },
  {
    "id": "nikolay",
    "name": "Nikolay Todorov",
    "displayRole": "ML engineer",
    "handle": "nikolay.dev",
    "bio": "Short bio.",
    "skills": [
      "Python",
      "PyTorch",
      "LLMs",
      "Eval"
    ],
    "teamId": "nullptr"
  },
  {
    "id": "teodora",
    "name": "Teodora Ivanova",
    "displayRole": "ML",
    "handle": "teodora.dev",
    "bio": "Short bio.",
    "skills": [
      "Python",
      "Fine-tuning",
      "RAG"
    ],
    "teamId": "rakia"
  },
  {
    "id": "stefan",
    "name": "Stefan Georgiev",
    "displayRole": "Backend",
    "handle": "stefan.dev",
    "bio": "Short bio.",
    "skills": [
      "Go",
      "PostgreSQL",
      "APIs",
      "Docker"
    ],
    "teamId": "rakia"
  },
  {
    "id": "aleks",
    "name": "Aleksandar Nikolov",
    "displayRole": "Data",
    "handle": "aleks.dev",
    "bio": "Short bio.",
    "skills": [
      "SQL",
      "Pandas",
      "Dashboards"
    ],
    "teamId": "rakia"
  },
  {
    "id": "viktoria",
    "name": "Viktoria Stoyanova",
    "displayRole": "Frontend",
    "handle": "viktoria.dev",
    "bio": "Short bio.",
    "skills": [
      "React",
      "TypeScript",
      "CSS",
      "Animation"
    ],
    "teamId": "tram5"
  },
  {
    "id": "boris",
    "name": "Boris Angelov",
    "displayRole": "Backend",
    "handle": "boris.dev",
    "bio": "Short bio.",
    "skills": [
      "Go",
      "PostgreSQL",
      "APIs",
      "Docker"
    ],
    "teamId": "tram5"
  },
  {
    "id": "elena",
    "name": "Elena Marinova",
    "displayRole": "PM",
    "handle": "elena.dev",
    "bio": "Short bio.",
    "skills": [
      "Roadmaps",
      "Pitching",
      "User interviews"
    ],
    "teamId": "tram5"
  },
  {
    "id": "dimitar",
    "name": "Dimitar Kostov",
    "displayRole": "Hardware",
    "handle": "dimitar.dev",
    "bio": "Short bio.",
    "skills": [
      "Arduino",
      "ESP32",
      "Soldering"
    ],
    "teamId": "vitosha"
  },
  {
    "id": "kalina",
    "name": "Kalina Hristova",
    "displayRole": "Frontend",
    "handle": "kalina.dev",
    "bio": "Short bio.",
    "skills": [
      "React",
      "TypeScript",
      "CSS",
      "Animation"
    ],
    "teamId": "vitosha"
  },
  {
    "id": "petar",
    "name": "Petar Iliev",
    "displayRole": "Backend",
    "handle": "petar.dev",
    "bio": "Short bio.",
    "skills": [
      "Go",
      "PostgreSQL",
      "APIs",
      "Docker"
    ],
    "teamId": "vitosha"
  },
  {
    "id": "yana",
    "name": "Yana Pavlova",
    "displayRole": "Design",
    "handle": "yana.dev",
    "bio": "Short bio.",
    "skills": [
      "Figma",
      "Branding",
      "Motion"
    ],
    "teamId": "vitosha"
  },
  {
    "id": "radost",
    "name": "Radost Yordanova",
    "displayRole": "Full-stack",
    "handle": "radost.dev",
    "bio": "Short bio.",
    "skills": [
      "Next.js",
      "Node",
      "Prisma"
    ],
    "teamId": "sofstack"
  },
  {
    "id": "martin",
    "name": "Martin Vasilev",
    "displayRole": "Backend",
    "handle": "martin.dev",
    "bio": "Short bio.",
    "skills": [
      "Go",
      "PostgreSQL",
      "APIs",
      "Docker"
    ],
    "teamId": "sofstack"
  },
  {
    "id": "hristo",
    "name": "Hristo Popov",
    "displayRole": "ML",
    "handle": "hristo.dev",
    "bio": "Short bio.",
    "skills": [
      "Python",
      "Fine-tuning",
      "RAG"
    ],
    "teamId": "cherni"
  },
  {
    "id": "simona",
    "name": "Simona Atanasova",
    "displayRole": "Data",
    "handle": "simona.dev",
    "bio": "Short bio.",
    "skills": [
      "SQL",
      "Pandas",
      "Dashboards"
    ],
    "teamId": "cherni"
  },
  {
    "id": "ivo",
    "name": "Ivo Kirov",
    "displayRole": "Backend",
    "handle": "ivo.dev",
    "bio": "Short bio.",
    "skills": [
      "Go",
      "PostgreSQL",
      "APIs",
      "Docker"
    ],
    "teamId": "cherni"
  },
  {
    "id": "desi",
    "name": "Desislava Raykova",
    "displayRole": "Design",
    "handle": "desi.dev",
    "bio": "Short bio.",
    "skills": [
      "Figma",
      "Branding",
      "Motion"
    ],
    "teamId": "cherni"
  },
  {
    "id": "plamen",
    "name": "Plamen Stoev",
    "displayRole": "DevOps",
    "handle": "plamen.dev",
    "bio": "Short bio.",
    "skills": [
      "Kubernetes",
      "CI/CD",
      "Cloud"
    ],
    "teamId": "cherni"
  }
];

export async function listTeams() {
  await wait();
  return teams.map(toResponse);
}

export async function getTeam(teamId) {
  await wait();
  const team = teams.find((t) => t.id === teamId);
  if (!team) throw notFound('Team');
  return toResponse(team);
}

export async function getPerson(personId) {
  await wait();
  const person = people.find((p) => p.id === personId);
  if (!person) throw notFound('Person');
  return copy(person);
}

export async function registerTeam(body) {
  await wait(400);
  const slug = body.teamName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'team';
  const teamId = `${slug}-${Date.now().toString(36)}`;
  const captain = { id: `${teamId}-captain`, name: body.captainName, displayRole: 'Captain', handle: '', bio: 'Short bio.', skills: [], teamId };
  const team = {
    id: teamId,
    name: body.teamName,
    track: body.track,
    pitch: 'Project description.',
    stack: [],
    members: [{ id: captain.id, name: captain.name, displayRole: captain.displayRole }],
    openRoles: Array.from({ length: Math.max(0, body.teamSize - 1) }, () => 'Member'),
  };
  people.push(captain);
  teams.push(team);
  return { team: toResponse(team), captainId: captain.id };
}

export async function requestToJoin() {
  await wait();
  return { ok: true };
}

// An example team wants exactly its members plus its open roles. Its track (plain text) shows only once
// config.js lists tracks.
function toResponse(team) {
  return { ...copy(team), track: EVENT.tracks.length > 0 ? team.track : null, targetSize: team.members.length + team.openRoles.length };
}
