# TaskFlow

A dark-themed project management application inspired by Trello, built using Next.js, React, TypeScript and Supabase.

## Features

- Create, rename and delete boards
- Create, rename and delete lists
- Create, edit and delete tasks
- Drag and drop tasks between lists
- Task priorities: High, Medium and Low
- Dashboard statistics
- Persistent cloud database using Supabase
- Responsive dark UI

## Tech Stack

- Next.js
- React
- TypeScript
- Supabase
- PostgreSQL
- CSS

## Database Structure

- **Boards:** Stores board names and IDs.
- **Lists:** Stores lists connected to boards.
- **Cards:** Stores tasks, descriptions, priorities and list associations.

## How to Run

1. Clone the repository.
2. Install dependencies using `npm install`.
3. Configure `.env.local` with your Supabase URL and publishable key.
4. Run `npm run dev`.
5. Open `http://localhost:3000`.

## Project Goal

TaskFlow simplifies project organization by allowing users to manage projects, tasks, priorities and workflow stages through a single dashboard.
