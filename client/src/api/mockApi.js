// Example data used when no backend is configured (VITE_API_URL empty).
// It uses the prototype's field names; adapters.js turns it into the same UI shapes as the real backend's JSON.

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
        "role": "Backend"
      },
      {
        "id": "georgi",
        "name": "Georgi Dimitrov",
        "role": "Frontend"
      },
      {
        "id": "mila",
        "name": "Mila Koleva",
        "role": "Product design"
      },
      {
        "id": "nikolay",
        "name": "Nikolay Todorov",
        "role": "ML engineer"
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
        "role": "ML"
      },
      {
        "id": "stefan",
        "name": "Stefan Georgiev",
        "role": "Backend"
      },
      {
        "id": "aleks",
        "name": "Aleksandar Nikolov",
        "role": "Data"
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
        "role": "Frontend"
      },
      {
        "id": "boris",
        "name": "Boris Angelov",
        "role": "Backend"
      },
      {
        "id": "elena",
        "name": "Elena Marinova",
        "role": "PM"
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
        "role": "Hardware"
      },
      {
        "id": "kalina",
        "name": "Kalina Hristova",
        "role": "Frontend"
      },
      {
        "id": "petar",
        "name": "Petar Iliev",
        "role": "Backend"
      },
      {
        "id": "yana",
        "name": "Yana Pavlova",
        "role": "Design"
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
        "role": "Full-stack"
      },
      {
        "id": "martin",
        "name": "Martin Vasilev",
        "role": "Backend"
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
        "role": "ML"
      },
      {
        "id": "simona",
        "name": "Simona Atanasova",
        "role": "Data"
      },
      {
        "id": "ivo",
        "name": "Ivo Kirov",
        "role": "Backend"
      },
      {
        "id": "desi",
        "name": "Desislava Raykova",
        "role": "Design"
      },
      {
        "id": "plamen",
        "name": "Plamen Stoev",
        "role": "DevOps"
      }
    ],
    "openRoles": []
  }
];

const people = [
  {
    "id": "ivana",
    "name": "Ivana Petrova",
    "role": "Backend",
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
    "role": "Frontend",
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
    "role": "Product design",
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
    "role": "ML engineer",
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
    "role": "ML",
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
    "role": "Backend",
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
    "role": "Data",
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
    "role": "Frontend",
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
    "role": "Backend",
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
    "role": "PM",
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
    "role": "Hardware",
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
    "role": "Frontend",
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
    "role": "Backend",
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
    "role": "Design",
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
    "role": "Full-stack",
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
    "role": "Backend",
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
    "role": "ML",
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
    "role": "Data",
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
    "role": "Backend",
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
    "role": "Design",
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
    "role": "DevOps",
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
  return copy(teams);
}

export async function getTeam(teamId) {
  await wait();
  const team = teams.find((t) => t.id === teamId);
  if (!team) throw notFound('Team');
  return copy(team);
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
  const captain = { id: `${teamId}-captain`, name: body.captainName, role: 'Captain', handle: '', bio: 'Short bio.', skills: [], teamId };
  const team = {
    id: teamId,
    name: body.teamName,
    track: body.track,
    pitch: 'Project description.',
    stack: [],
    members: [{ id: captain.id, name: captain.name, role: captain.role }],
    openRoles: Array.from({ length: Math.max(0, body.teamSize - 1) }, () => 'Member'),
  };
  people.push(captain);
  teams.push(team);
  return { team: copy(team), captainId: captain.id };
}

export async function requestToJoin() {
  await wait();
  return { ok: true };
}
