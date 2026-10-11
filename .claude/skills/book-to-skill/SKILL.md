---
name: book-to-skill
description: >
  将书籍、课程、访谈、文档转换为可复用的 Claude Code Skill。
  触发条件：用户提供文档（PDF/Markdown/课程内容）并要求"转 Skill""做成 skill""提取为技能"。
  不要用于：直接阅读文档、代码审查、数据处理。
version: 1.0.0
lastUpdated: 2026-10-11
---

# Book-to-Skill — Convert Documents to Claude Code Skills

Convert books, courses, interviews, and documentation into reusable Claude Code skills.

## What it does
- Extracts key concepts from documents
- Structures knowledge as actionable skills
- Creates documentation and examples
- Makes expertise portable across projects

## Usage
When you have a document (PDF, Markdown, course content) and want to turn it into a skill:

1. Read the document content
2. Extract core concepts and methods
3. Structure as a SKILL.md file
4. Save to `.claude/skills/<skill-name>/SKILL.md`

## Skill Structure
```markdown
# <Skill Name>

## Purpose
What this skill helps with

## When to Use
Triggers for this skill

## Steps
1. Step one
2. Step two
3. Step three

## Examples
- Example usage

## References
- Source document link
```

## Sources
- Books
- Courses/training materials
- Interviews with experts
- Documentation
- Research papers

## Output
- Reusable SKILL.md files
- Structured knowledge in `.claude/skills/`
- searchable expertise

## When to use
- Converting client training materials to skills
- Documenting internal processes
- Creating domain-specific expertise
- Preserving institutional knowledge

## Use when
- User provides a document (PDF, Markdown, DOCX, etc.) and requests skill creation
- Need to document internal processes or procedures for knowledge sharing
- Creating standardized skills from external courses or certifications
- Preserving institutional knowledge that would otherwise be lost

## Alternatives
- Manual skill creation (slower)
- archive-learning (for past sessions, not documents)
- Custom tools for specific document types
