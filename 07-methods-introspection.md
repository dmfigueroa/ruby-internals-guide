# 07 — Methods: Introspection, Calling, and `prepend` Deep-Dive

**Time:** 2–3 hours  
**Goal:** Know all the ways to discover what methods an object has, call methods dynamically, and use `prepend` to wrap behavior without monkey-patching.

---

## 1. Discovering What Methods an Object Has

Ruby gives you a rich set of methods to inspect other methods at runtime.

### The full toolkit

```ruby
class Animal
  def breathe; end
  private
  def digest; end
end

class Dog < Animal
  def bark; end
  def fetch; end
end

dog = Dog.new
```

| Call | Returns | Notes |
|------|---------|-------|
| `dog.methods` | All public + protected methods (inherited too) | Very long list |
| `dog.public_methods` | Same as `methods` by default | Pass `false` to skip inherited |
| `dog.public_methods(false)` | Only methods defined directly on `Dog` | `:bark`, `:fetch` |
| `dog.private_methods` | Private methods (include inherited) | `:digest`, plus Ruby internals |
| `dog.private_methods(false)` | Private methods only from `Dog` | |
| `dog.protected_methods` | Protected methods | |
| `dog.respond_to?(:bark)` | `true` | Checks public methods |
| `dog.respond_to?(:digest)` | `false` | Private methods return false by default |
| `dog.respond_to?(:digest, true)` | `true` | Second arg `true` includes private |
| `Dog.instance_methods(false)` | Instance methods defined on `Dog` only | `:bark`, `:fetch` |
| `Dog.public_instance_methods(false)` | Same, explicitly public | |
| `Dog.private_instance_methods(false)` | Private instance methods on `Dog` | |
| `dog.singleton_methods` | Methods on this specific object's singleton class | |

```ruby
Dog.instance_methods(false)          # => [:bark, :fetch]
Dog.ancestors                        # => [Dog, Animal, Object, Kernel, BasicObject]
dog.method(:bark).owner              # => Dog
dog.method(:breathe).owner          # => Animal
```

---

## 2. The `method` Object

`obj.method(:name)` returns a **`Method` object** — a first-class object representing a method bound to a specific receiver. You can store it, pass it around, and call it later.

```ruby
m = dog.method(:bark)
m.call          # same as dog.bark
m.arity         # => 0  (number of required arguments)
m.owner         # => Dog
m.receiver      # => dog  (the specific instance it's bound to)
m.unbind        # => UnboundMethod (detached from receiver)
```

### Passing methods as arguments

```ruby
def double(x); x * 2; end

[1, 2, 3].map(&method(:double))   # => [2, 4, 6]
```

`method(:name)` + `&` converts a method to a `Proc`, which is useful for passing to iterators.

### `UnboundMethod` — attach to a different instance

```ruby
unbound = Dog.instance_method(:bark)
# UnboundMethod — not bound to any specific dog yet

other_dog = Dog.new
bound = unbound.bind(other_dog)
bound.call   # => same as other_dog.bark
```

Rarely needed in day-to-day code, but used by mocking frameworks and serializers.

---

## 3. Calling Methods Dynamically: `send` and `public_send`

### `send`

Calls a method by name (as a string or symbol). Bypasses visibility — can call private methods.

```ruby
class Secret
  def public_info
    "I am public"
  end

  private

  def hidden
    "I am private"
  end
end

s = Secret.new
s.send(:public_info)   # => "I am public"
s.send(:hidden)        # => "I am private"  ← bypasses private!
```

### `public_send`

Same as `send` but **respects visibility**. Raises `NoMethodError` on private methods. Use this when calling user-supplied method names.

```ruby
s.public_send(:public_info)   # => "I am public"
s.public_send(:hidden)        # => NoMethodError: private method 'hidden' called
```

**Rule of thumb:** Prefer `public_send` unless you have a specific reason to call private methods. Using `send` on arbitrary user input is a security concern — it could expose private methods like `object_id`, `instance_variable_set`, etc.

### With arguments

```ruby
"hello world".send(:split, " ")          # => ["hello", "world"]
"hello world".public_send(:split, " ")   # same
```

### Practical use: dynamic dispatch

```ruby
class Formatter
  def format_csv(data);  data.join(","); end
  def format_json(data); data.to_json;  end
  def format_html(data); "<ul>#{data.map { |d| "<li>#{d}</li>" }.join}</ul>"; end
end

format_type = "csv"   # comes from user input or config
formatter = Formatter.new
formatter.public_send("format_#{format_type}", [1, 2, 3])
# => "1,2,3"
```

---

## 4. `define_method` — Create Methods Dynamically

Already covered in Module 05, but here's the full picture:

```ruby
class MyClass
  # define_method is a class method
  define_method(:greet) do |name|
    "Hello, #{name}!"
  end

  # equivalent to:
  def greet(name)
    "Hello, #{name}!"
  end
end
```

**Key difference:** `define_method` takes a block, so it **closes over the surrounding scope**:

```ruby
class Api
  BASE_URL = "https://api.example.com"

  [:users, :posts, :comments].each do |resource|
    define_method("fetch_#{resource}") do
      "GET #{BASE_URL}/#{resource}"   # closes over `resource`
    end
  end
end

Api.new.fetch_users    # => "GET https://api.example.com/users"
Api.new.fetch_posts    # => "GET https://api.example.com/posts"
```

With `def`, you can't close over variables — the method body is a new scope. With `define_method`, you can.

---

## 5. `prepend` Deep-Dive — Wrapping Methods Cleanly

`prepend` inserts a module **before** the class in the ancestor chain (see Module 02). This means the module's methods run first, can call `super` to delegate to the original, and the original class is never modified.

### The decorator pattern

```ruby
module Logging
  def save
    puts "[LOG] Saving #{self.class}..."
    result = super
    puts "[LOG] Saved. Result: #{result}"
    result
  end
end

class Record
  prepend Logging

  def save
    "saved!"
  end
end

Record.new.save
# [LOG] Saving Record...
# [LOG] Saved. Result: saved!
```

### `prepend` vs monkey-patching

**Monkey-patching** (reopening a class) loses the original method:

```ruby
class String
  def upcase
    "MONKEY: #{super}"  # if you accidentally forget super, original is gone
  end
end
```

**`prepend`** keeps the original and lets you call it via `super`:

```ruby
module SafeUpcase
  def upcase
    "SAFE: #{super}"   # super calls String's original upcase
  end
end

String.prepend(SafeUpcase)
"hello".upcase   # => "SAFE: HELLO"
```

### Introspecting `prepend`

```ruby
Record.ancestors
# => [Logging, Record, Object, Kernel, BasicObject]
#      ↑ prepended modules come first

Record.ancestors.first   # => Logging
```

### Using `prepend` in a gem

Many gems use `prepend` to instrument or wrap existing methods without touching the original class. ActiveSupport uses it internally for callbacks. Benchmark wrappers use it. ORMs use it for dirty tracking.

---

## 6. `method_defined?`, `instance_method`, and Friends

Useful for checking and reflecting on methods **at the class level** (not instance level):

```ruby
Dog.method_defined?(:bark)              # => true  (public or protected)
Dog.public_method_defined?(:bark)       # => true
Dog.private_method_defined?(:digest)    # => true  (defined on Animal, inherited)

Dog.instance_method(:bark)              # => #<UnboundMethod: Dog#bark>
Dog.instance_method(:bark).arity        # => 0
```

Check before calling (safe dynamic dispatch):

```ruby
def maybe_call(obj, method_name)
  if obj.respond_to?(method_name)
    obj.public_send(method_name)
  else
    "#{obj.class} doesn't respond to #{method_name}"
  end
end
```

---

## 7. `callable?` — Procs, Lambdas, and `Method` Objects

All of these can be called with `.call`:

```ruby
# Proc
my_proc = Proc.new { |x| x * 2 }
my_proc.call(5)    # => 10
my_proc.(5)        # shorthand: obj.(args) calls obj.call(args)
my_proc[5]         # another shorthand

# Lambda
my_lambda = ->(x) { x * 2 }
my_lambda.call(5)   # => 10

# Method object
m = 5.method(:+)
m.call(3)    # => 8   (5 + 3)

# All respond to call — duck typing
[my_proc, my_lambda, m].each { |callable| puts callable.call(5) }
```

**`Proc` vs `Lambda` differences:**
| | Proc | Lambda |
|---|---|---|
| Arity check | Loose (extra args ignored, missing = nil) | Strict (raises ArgumentError) |
| `return` behavior | Returns from enclosing method | Returns from lambda only |
| `lambda?` | `false` | `true` |

---

## 8. All the Ways to Call a Method — Summary

```ruby
obj = "hello"

# Direct call
obj.upcase

# send (allows private)
obj.send(:upcase)

# public_send (respects visibility)
obj.public_send(:upcase)

# Method object
m = obj.method(:upcase)
m.call

# via Proc conversion
[:upcase, :downcase].map { |m| obj.send(m) }

# define_method (at class definition time)
String.define_method(:shout) { upcase + "!" }
obj.shout   # => "HELLO!"

# tap into the object model
obj.instance_eval { upcase }   # evaluates in context of obj
```

---

## Exercises

### Exercise 1 — Method introspection hunt

In IRB, explore a familiar class:

```ruby
require 'date'

d = Date.today

# Answer each question before running:
d.public_methods(false)         # What methods does Date define directly?
d.method(:+).owner              # Who defines `+` on Date?
d.method(:+).arity              # How many args does it take?
Date.instance_methods(false).sort   # All instance methods on Date
Date.respond_to?(:today)            # Is :today a class method?
Date.method(:today).owner           # Who defines it?
```

**Challenge:** Find a method on `Date` that's inherited from `Comparable`. Verify with `.owner`.

---

### Exercise 2 — Audit logger with `prepend`

Build a `Auditable` module that, when prepended, wraps `save` and `destroy` with audit logging:

```ruby
module Auditable
  def save
    puts "[AUDIT] #{self.class}#save called at #{Time.now}"
    super
  end

  def destroy
    puts "[AUDIT] #{self.class}#destroy called at #{Time.now}"
    super
  end
end

class Document
  prepend Auditable

  def save
    "Document saved"
  end

  def destroy
    "Document destroyed"
  end
end

Document.new.save
# [AUDIT] Document#save called at 2024-01-15 10:30:00
# => "Document saved"
```

**Extend it:** Make `Auditable` generic — let the including class specify which methods to audit:

```ruby
class Invoice
  prepend Auditable
  audit_methods :save, :destroy, :send_email
end
```

Hint: use `prepended` hook + `define_method` to wrap each method dynamically.

---

### Exercise 3 — Dynamic dispatcher with `public_send`

Build a `CommandRunner` that accepts a command name (string) and dispatches to the corresponding method, refusing to run anything that doesn't start with `run_`:

```ruby
class CommandRunner
  def run_report
    "Running report..."
  end

  def run_backup
    "Running backup..."
  end

  private

  def secret_admin_task
    "This should never be callable from outside"
  end

  def dispatch(command_name)
    method_name = "run_#{command_name}"
    if respond_to?(method_name)
      public_send(method_name)
    else
      raise ArgumentError, "Unknown command: #{command_name}"
    end
  end
end

runner = CommandRunner.new
runner.dispatch("report")           # => "Running report..."
runner.dispatch("backup")           # => "Running backup..."
runner.dispatch("secret_admin_task") # => ArgumentError
```

Why does `respond_to?` protect you here even without the prefix check?

---

## Resources

- [ruby-doc.org — Object#methods](https://ruby-doc.org/core/Object.html#method-i-methods)
- [ruby-doc.org — Object#send](https://ruby-doc.org/core/Object.html#method-i-send)
- [ruby-doc.org — Module#prepend](https://ruby-doc.org/core/Module.html#method-i-prepend)
- [RubyGuides — Ruby Method Objects](https://www.rubyguides.com/2019/06/ruby-method-object/)
- [RubyGuides — send method](https://www.rubyguides.com/2018/10/send-method/)
- **YouTube:** Search "Ruby send vs public_send" or "Ruby prepend module decorator pattern"

---

## What's Next

You've completed the full curriculum. Go back to [Module 06](06-dsl-mini-gem/README.md) and try the extension challenges — adding a `format` validator, custom messages, and `validate` blocks — applying `define_method`, `send`, and `prepend` from this module.
