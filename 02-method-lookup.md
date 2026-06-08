# 02 — Method Lookup (Method Resolution Order)

**Time:** 2 hours  
**Goal:** Understand exactly how Ruby decides which method to call. Predict `ancestors` output. Master `include` vs `prepend`.

---

## 1. The Core Idea: Everything Is an Object with a Class

In Ruby, when you call `obj.greet`, Ruby needs to answer: *which `greet` do I run?*

It does this by walking a **lookup chain** — an ordered list of classes and modules — until it finds a `greet` method definition. If it reaches the end without finding one, it falls back to `method_missing`.

---

## 2. The Lookup Chain (Full Picture)

```
obj.some_method

Step 1:  obj's singleton class (methods defined only on this object)
Step 2:  Any modules prepended into obj's class
Step 3:  obj's class itself
Step 4:  Any modules included into obj's class (in reverse inclusion order)
Step 5:  The superclass
Step 6:  Repeat steps 2–5 up the superclass chain
Step 7:  Kernel (mixed into Object)
Step 8:  BasicObject
         ↓
         NoMethodError  ← if nothing found, method_missing is called
                          if method_missing also not found → NoMethodError raised
```

You can read this chain at any time:

```ruby
class Animal; end
module Walkable; end
class Dog < Animal
  include Walkable
end

Dog.ancestors
# => [Dog, Walkable, Animal, Object, Kernel, BasicObject]
```

---

## 3. How `include` Works

`include` **inserts a module into the ancestor chain** directly above the including class, below its superclass.

```ruby
module Greetable
  def greet
    "Hello from Greetable"
  end
end

class Person
  include Greetable
end

Person.ancestors
# => [Person, Greetable, Object, Kernel, BasicObject]

Person.new.greet   # => "Hello from Greetable"
```

**Diagram:**

```
Before include:
  Person → Object → Kernel → BasicObject

After include Greetable:
  Person → Greetable → Object → Kernel → BasicObject
             ↑
        inserted here
```

**What if you include multiple modules?**

```ruby
module A
  def who; "A"; end
end

module B
  def who; "B"; end
end

class MyClass
  include A
  include B   # last included wins (inserted closer to the class)
end

MyClass.ancestors   # => [MyClass, B, A, Object, ...]
MyClass.new.who     # => "B"
```

The **last-included module wins** because it's inserted closer to the front of the chain.

---

## 4. How `prepend` Works

`prepend` inserts a module **before the class itself** in the lookup chain. This means the module's methods run first, even if the class defines the same method.

```ruby
module Logging
  def greet
    puts "[LOG] greet called"
    super   # calls the class's greet
  end
end

class Person
  prepend Logging

  def greet
    "Hello!"
  end
end

Person.ancestors
# => [Logging, Person, Object, Kernel, BasicObject]
#      ↑
#  comes BEFORE Person

Person.new.greet
# [LOG] greet called
# => "Hello!"
```

**Diagram:**

```
After prepend Logging:
  Logging → Person → Object → BasicObject
  ↑
  runs first — can call super to delegate to Person
```

This is the cleanest way to **wrap existing methods** without monkey-patching — used heavily in gems like `dry-rb` and ActiveSupport instrumentation.

---

## 5. `super` — Passing Control Up the Chain

`super` calls the **next method with the same name** up the lookup chain. It's not "call the parent class" — it's "call the next one in the ancestor list."

```ruby
module A
  def greet
    "A says hi, " + super
  end
end

module B
  def greet
    "B says hi, " + super
  end
end

class Base
  def greet
    "Base says hi"
  end
end

class Child < Base
  prepend A
  include B

  def greet
    "Child says hi, " + super
  end
end

Child.ancestors
# => [A, Child, B, Base, Object, ...]

Child.new.greet
# => "A says hi, Child says hi, B says hi, Base says hi"
```

The call flows through the ancestor chain in order.

---

## 6. What Happens When No Method Is Found

If Ruby exhausts the entire ancestor chain without finding the method, it calls `method_missing` on the object. If `method_missing` isn't defined (or also raises), you get `NoMethodError`.

```ruby
class Ghost
  def method_missing(name, *args)
    "You called #{name} with #{args.inspect}, but I'm a ghost 👻"
  end

  def respond_to_missing?(name, include_private = false)
    true   # tell callers we "have" this method
  end
end

Ghost.new.anything    # => "You called anything with [], but I'm a ghost 👻"
Ghost.new.foo(1, 2)   # => "You called foo with [1, 2], but I'm a ghost 👻"
```

**Always define `respond_to_missing?` alongside `method_missing`.** Otherwise `ghost.respond_to?(:foo)` returns false even though the call works, which breaks code that checks before calling.

---

## 7. Useful Introspection Methods

```ruby
obj = Dog.new

# What's in the chain?
Dog.ancestors

# Where is a specific method defined?
obj.method(:greet).owner        # => the class/module that owns it

# Does this object respond to a method?
obj.respond_to?(:greet)

# List all methods
obj.methods                     # includes inherited
obj.public_methods(false)       # only defined directly on this class

# Is a module in the chain?
Dog.include?(Walkable)          # => true
Dog.ancestors.include?(Walkable)
```

---

## Exercises

### Exercise 1 — Predict the winner

Run this code and verify your prediction:

```ruby
module A
  def greet; "Hello from A"; end
end

module B
  def greet; "Hello from B"; end
end

module C
  def greet; "Hello from C"; end
end

class Base
  include A
  def greet; "Hello from Base"; end
end

class Child < Base
  include B
  include C
end
```

**Before running**, write down:
1. What is `Child.ancestors`?
2. What does `Child.new.greet` return?
3. What does `Base.new.greet` return?

Then run it and verify. Use `obj.method(:greet).owner` to confirm which module/class owns the method that ran.

---

### Exercise 2 — Logging decorator with `prepend`

Build a `Timed` module that wraps any method called `run` and prints how long it took:

```ruby
module Timed
  def run
    start = Time.now
    result = super
    elapsed = Time.now - start
    puts "run took #{elapsed.round(4)}s"
    result
  end
end

class DataProcessor
  prepend Timed

  def run
    sleep(0.1)
    "processed!"
  end
end

DataProcessor.new.run
# run took 0.1001s
# => "processed!"
```

**Extend it:** Make `Timed` generic — wrap any method, not just `run`. Hint: use `Module#prepended` hook and `define_method`.

---

## Resources

- [RubyGuides — Ruby Inheritance](https://www.rubyguides.com/2019/07/ruby-inheritance/)
- [ruby-doc.org — Module#ancestors](https://ruby-doc.org/core/Module.html#method-i-ancestors)
- [Medium — include vs prepend vs extend](https://medium.com/@leo_hetsch/ruby-modules-include-vs-prepend-vs-extend-f09837a5b073)
- [Ruby Docs — method_missing](https://ruby-doc.org/core/BasicObject.html#method-i-method_missing)
- **YouTube:** Search "Ruby method lookup chain Dave Thomas" or "Ruby ancestors explained"

---

## What's Next

You now know how Ruby finds methods. In [Module 03](03-singleton-classes.md), we go deeper: every object has a **hidden class** attached only to it — and that's where class methods, singleton methods, and the entire metaclass system lives.
