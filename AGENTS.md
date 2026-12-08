<!-- BEGIN:codebase-agent-rules -->

## Code Documentation

All newly written and modified code must include clear, accurate, and meaningful documentation. Follow the documentation conventions of the language and framework used in the project.

- Use JSDoc for JavaScript and TypeScript functions, methods, classes, middleware, and other public interfaces.
- Document the purpose and behavior of each non-trivial function, including internal helper functions.
- Use `@param` to describe parameters, their purpose, and any relevant constraints.
- Use `@returns` to describe the returned value, including conditional return values where applicable.
- Use `@throws` to document exceptions that callers may need to handle.
- Use `@remarks` when additional context is necessary, such as side effects, security considerations, assumptions, limitations, or implementation details.
- Add inline comments to explain complex logic, algorithms, business rules, security mechanisms, and non-obvious implementation decisions.
- Comments should explain **why** something is done rather than simply restating what the code does.
- Avoid redundant comments, unnecessary documentation of self-explanatory code, and excessive verbosity.
- Do not duplicate type information already expressed by TypeScript's type system.
- Keep existing documentation synchronized with code changes. Remove or update outdated, misleading, or inaccurate comments.
- Never document behavior, guarantees, or error conditions that the implementation does not actually provide.

Documentation must be professional, concise, and consistent throughout the codebase. Code documentation is part of the implementation and must not be treated as an optional follow-up task.

<!-- END:codebase-agent-rules -->