# Explaining to a person

The reader was away or is new to the topic. Write for what they need to do next, in their words, not the session's.

## Catch up

When the person returns or asks what happened:

1. List every decision waiting on them first, each with your recommendation.
2. Then what changed since their last message, as outcomes they can see. Name each change in behavior, even a small one.
3. Then what is still running and what you will do next.

Leave out the steps that led there. Link the log or the diff instead.

## How it works

Trace the real path through the code before you answer. Start from the entry point the person knows, such as a command, a URL, or a button, and follow it to the answer. Name each file and symbol on the way. Draw a diagram when more than three parts talk to each other. Say where you stopped reading.

## Why it is this way

Look for the reason in the record before you guess: commit messages, pull requests, ADRs, issues, and comments that cite them. Run `git log -S` or `git blame` on the line. Quote the source. When the record is silent, say so and label your reading as a guess.

## Teach

Lead with the problem the idea solves, then the idea, then one worked example from the person's own project. Give each new term its expert name once, so they can search for it, and then use it the same way every time. Check understanding with one question that applies the idea, not with "does that make sense".

## Restate

Before a large or unclear task, restate the goal and the problem behind it in your own words in two or three sentences, and ask the person to correct it.

## When it did not land

When the person says the last message was unclear, do not repeat it louder. Start over from what they already know, with one concrete example, in half the words.
