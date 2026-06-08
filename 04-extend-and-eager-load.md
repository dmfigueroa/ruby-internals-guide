# 04 — `extend` vs `include` & Eager Load

**Time:** 2 hours  
**Goal:** Understand the mechanical difference between `extend` and `include`, decode `ActiveSupport::Concern`, and understand how Rails loads code in production via Zeitwerk.

---

## 1. `include` vs `extend` — The Core Difference

Both mix a module's methods into something. The difference is **where** the methods end up.

| | `include` | `extend` |
|---|---|---|
| Methods become... | **instance methods** of the class | **singleton (class) methods** of the object |
| Inserted into... | class's ancestor chain | object's singleton class ancestor chain |
| Used on... | `class MyClass; include M; end` | `class MyClass; extend M; end` OR `obj.extend(M)` |

```ruby
module Greetable
  def greet
    "Hello!"
  end
end

class WithInclude
  include Greetable
end

class WithExtend
  extend Greetable
end

WithInclude.new.greet   # ✓  instance method
WithInclude.greet       # ✗  NoMethodError

WithExtend.greet        # ✓  class method (singleton method)
WithExtend.new.greet    # ✗  NoMethodError
```

---

## 2. What `extend` Actually Does (Under the Hood)

From Module 03, you know every object has a singleton class. `extend` simply **includes the module into that object's singleton class**:

```
MyClass.extend(M)

is equivalent to:

class << MyClass     # open MyClass's singleton class
  include M          # insert M into its ancestor chain
end
```

Diagram:

```
After include Greetable:
  instance lookup:  MyInstance → MyClass → Greetable → Object

After extend Greetable:
  class lookup:     #<Class:MyClass> → Greetable → #<Class:Object>
  (MyClass's singleton class gets Greetable in its chain)
```

You can also `extend` a specific instance at runtime:

```ruby
module Debuggable
  def debug
    "I am a #{self.class} with #{instance_variables}"
  end
end

user = User.new
user.extend(Debuggable)   # only this user object gets debug
user.debug                # works
User.new.debug            # NoMethodError — other instances unaffected
```

---

## 3. The Common Pattern: Include + Extend Together

A frequent need: one module that adds **both** instance methods and class methods to the including class. The classic solution:

```ruby
module MyFeature
  # instance methods go here
  def instance_hello
    "hello from instance"
  end

  # class methods nested inside
  module ClassMethods
    def class_hello
      "hello from class"
    end
  end

  # hook called when module is included
  def self.included(base)
    base.extend(ClassMethods)
  end
end

class MyClass
  include MyFeature
end

MyClass.new.instance_hello   # => "hello from instance"
MyClass.class_hello          # => "hello from class"
```

**What happens step by step:**
1. `include MyFeature` triggers `MyFeature.included(MyClass)`
2. Inside the hook, `MyClass.extend(ClassMethods)` adds `ClassMethods` into `MyClass`'s singleton class
3. Result: instance methods from `MyFeature`, class methods from `ClassMethods`

---

## 4. `ActiveSupport::Concern` — Rails' Cleaner Version

Rails ships `ActiveSupport::Concern` to reduce the boilerplate above. Here's what it compiles to:

```ruby
# With ActiveSupport::Concern:
module MyFeature
  extend ActiveSupport::Concern

  included do
    # code here runs in the context of the including class
    # great for: has_many, validates, scope, callbacks
    validates :name, presence: true
  end

  module ClassMethods
    def class_hello
      "hello from class"
    end
  end

  def instance_hello
    "hello from instance"
  end
end
```

**Under the hood**, `ActiveSupport::Concern`:
1. Stores the `included` block and runs it when the module is included
2. Automatically calls `base.extend(ClassMethods)` if a `ClassMethods` submodule exists
3. Handles dependency chains (concern A depends on concern B — both get included properly)

So `ActiveSupport::Concern` is just a polished wrapper around the `self.included` + `extend ClassMethods` pattern you already know.

**Diagram:**

```
module MyFeature
  extend ActiveSupport::Concern    ← makes MyFeature aware of the convention

  included { }     ← stored, run at include-time in including class's context
  module ClassMethods { }  ← auto-extended into including class's singleton
  def instance_method; end ← goes into including class's instance methods
```

---

## 5. Eager Load — Why Rails Loads Everything at Boot

In development, Rails uses **lazy autoloading**: when you reference `User`, Zeitwerk automatically loads `app/models/user.rb` on demand. This is fast for boot but unsafe for production.

In production (`config.eager_load = true`), Rails calls `eager_load!` which:
1. Walks all `autoload_paths` (`app/models`, `app/controllers`, etc.)
2. Requires every `.rb` file it finds
3. This defines every constant before any request arrives

**Why this matters:**

```
Thread A: require 'user'   ← starts loading user.rb
Thread B: User.find(1)     ← User not fully defined yet!  → NameError
```

With eager loading, all files are loaded **before** the web server forks or starts threads, so there are no races.

---

## 6. Zeitwerk — Modern Autoloading

Rails 6+ uses **Zeitwerk** for autoloading. The key idea:

> Instead of `const_missing`, Zeitwerk builds a map of constant names to file paths **at boot time**. When a constant is first accessed, it loads the mapped file.

```
app/models/user.rb            → User
app/models/admin/profile.rb   → Admin::Profile
app/services/billing/invoice_generator.rb → Billing::InvoiceGenerator
```

The convention: **file path mirrors constant hierarchy**.

```ruby
# Zeitwerk sets this up internally:
loader.push_dir("app/models")
loader.setup

# Now accessing User triggers:
#   loader.load_file("app/models/user.rb")
# which is essentially:
#   require "app/models/user.rb"
```

**In development:** Zeitwerk reloads changed files between requests.  
**In production:** `eager_load!` loads all files upfront. Zeitwerk still manages the map.

---

## 7. Visualizing the Difference

```
DEVELOPMENT (lazy autoload):
  Request arrives → reference User → Zeitwerk loads user.rb → User defined ✓

PRODUCTION (eager load):
  Boot → Rails calls eager_load! → all .rb files required → User defined ✓
  Request arrives → User already defined ✓ (no file I/O during request)
```

---

## Exercises

### Exercise 1 — include vs extend side by side

```ruby
module Timestamps
  def created_at
    @created_at ||= Time.now
  end

  def updated_at
    @updated_at ||= Time.now
  end
end

class Post
  include Timestamps
end

class Comment
  extend Timestamps
end
```

In IRB, run:
- `Post.new.created_at` vs `Post.created_at`
- `Comment.created_at` vs `Comment.new.created_at`
- `Post.ancestors` vs `Post.singleton_class.ancestors`
- `Comment.singleton_class.ancestors`

Write down what's different in the ancestor chains.

---

### Exercise 2 — Simulate `ActiveSupport::Concern` from scratch

Without using `ActiveSupport::Concern`, implement the same pattern manually:

```ruby
module Auditable
  def self.included(base)
    base.extend(ClassMethods)
    base.instance_variable_set(:@audit_fields, [])
  end

  module ClassMethods
    def audit(field)
      @audit_fields ||= []
      @audit_fields << field
    end

    def audited_fields
      @audit_fields
    end
  end

  def audit_log
    self.class.audited_fields.map { |f| "#{f}: #{send(f)}" }.join(", ")
  end
end

class Invoice
  include Auditable
  attr_accessor :amount, :status

  audit :amount
  audit :status
end

inv = Invoice.new
inv.amount = 100
inv.status = "paid"
inv.audit_log   # => "amount: 100, status: paid"
```

Run this, then verify:
- `Invoice.ancestors` — where is `Auditable`?
- `Invoice.singleton_class.ancestors` — where is `Auditable::ClassMethods`?

---

## Resources

- [RubyGuides — include vs extend](https://www.rubyguides.com/2020/03/include-vs-extend-ruby/)
- [Rails API — ActiveSupport::Concern](https://api.rubyonrails.org/classes/ActiveSupport/Concern.html)
- [Rails Autoloading Hell (old article, great for understanding WHY Zeitwerk exists)](https://www.urbanautomaton.com/blog/2013/08/27/rails-autoloading-hell/)
- [Zeitwerk README](https://github.com/fxn/zeitwerk)
- **YouTube:** Search "Rails Zeitwerk autoloading explained" or "Ruby extend vs include Graceful Dev"

---

## What's Next

In [Module 05](05-dsl-techniques.md) we apply everything so far to build DSLs — using `instance_eval`, `define_method`, `method_missing`, and class macros to create expressive, declarative Ruby APIs.
