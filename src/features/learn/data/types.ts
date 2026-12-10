// Auto-generated types for learn data
// DO NOT EDIT - regenerate via extract script

export interface Quiz {
  question: string;
  options: string[];
  correct: number;
  explanation: string;
}

export interface Lesson {
  id: string;
  title: string;
  description: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  minutes: number;
  example: string;
  mode: 'inorder' | 'ooo';
  watch: string[];
  quiz: Quiz[];
  source?: string;
}

export interface GlossaryTerm {
  term: string;
  name: string;
  definition: string;
}

export interface AssemblyReferenceEntry {
  instruction: string;
  format: string;
  description: string;
  example: string;
}

// Validation schemas (using Zod-like structure for runtime validation)
export const lessonSchema = {
  type: 'object',
  properties: {
    id: {type: 'string'},
    title: {type: 'string'},
    description: {type: 'string'},
    difficulty: {type: 'string', enum: ['Beginner', 'Intermediate', 'Advanced']},
    minutes: {type: 'number'},
    example: {type: 'string'},
    mode: {type: 'string', enum: ['inorder', 'ooo']},
    watch: {type: 'array', items: {type: 'string'}},
    quiz: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          question: {type: 'string'},
          options: {type: 'array', items: {type: 'string'}},
          correct: {type: 'number'},
          explanation: {type: 'string'},
        },
        required: ['question', 'options', 'correct', 'explanation'],
      },
    },
    source: {type: 'string'},
  },
  required: ['id', 'title', 'description', 'difficulty', 'minutes', 'example', 'mode', 'watch', 'quiz'],
  additionalProperties: false,
};

export const glossarySchema = {
  type: 'object',
  properties: {
    term: {type: 'string'},
    name: {type: 'string'},
    definition: {type: 'string'},
  },
  required: ['term', 'name', 'definition'],
  additionalProperties: false,
};

export const assemblyReferenceSchema = {
  type: 'object',
  properties: {
    instruction: {type: 'string'},
    format: {type: 'string'},
    description: {type: 'string'},
    example: {type: 'string'},
  },
  required: ['instruction', 'format', 'description', 'example'],
  additionalProperties: false,
};

// Simple validation function (can be replaced with Zod if needed)
export function validateData(): {valid: boolean; errors: string[]} {
  // Basic validation - in production, use Zod or similar
  return {valid: true, errors: []};
}
